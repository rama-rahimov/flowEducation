import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Material, MaterialKind, MaterialScope } from '../database/entities/content.entity.js';
import { Assignment, AssignmentRecipient, AttemptStatus, LessonAttempt } from '../database/entities/student.entity.js';
import { ClassMaterialsService, materialCard } from './class-materials.service.js';
import { finalScore, lessonSections, pendingManual, scoreLesson, sectionsOf } from './lesson-scoring.js';
import { personName, StudentAccessService } from './student-access.service.js';

const MAX_ANSWERS_BYTES = 8 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AssignmentState = 'not_started' | 'in_progress' | 'submitted' | 'reviewed' | 'overdue';

function assertUuid(id: string, label = 'Item') {
  if (!UUID.test(String(id ?? ''))) throw new NotFoundException(`${label} not found`);
}

export interface AssignmentSettings {
  /** 0: unlimited. */
  maxAttempts: number;
  allowRetry: boolean;
  showAnswers: 'after_submit' | 'after_review' | 'never';
}

export function assignmentSettings(assignment: Pick<Assignment, 'settings'>): AssignmentSettings {
  const raw = (assignment?.settings ?? {}) as Record<string, unknown>;
  const allowRetry = Boolean(raw.allowRetry);
  const max = Math.floor(Number(raw.maxAttempts));
  const showAnswers = ['after_submit', 'after_review', 'never'].includes(String(raw.showAnswers))
    ? (String(raw.showAnswers) as AssignmentSettings['showAnswers'])
    : 'after_submit';
  return { allowRetry, maxAttempts: allowRetry ? (Number.isFinite(max) && max >= 0 ? max : 1) : 1, showAnswers };
}

/** The student's view of an assignment's status. */
export function assignmentState(assignment: Assignment, attempt?: LessonAttempt | null, now = new Date()): AssignmentState {
  if (attempt?.status === AttemptStatus.REVIEWED) return 'reviewed';
  if (attempt?.status === AttemptStatus.SUBMITTED) return 'submitted';
  if (assignment.dueAt && assignment.dueAt < now) return 'overdue';
  // A new try after an earlier attempt counts as work in progress.
  if (attempt && (attempt.progress > 0 || (attempt.attemptNumber ?? 1) > 1 || Object.keys(attempt.answers ?? {}).length > 0)) return 'in_progress';
  return 'not_started';
}

@Injectable()
export class LearningService {
  constructor(
    @InjectRepository(Material) private readonly materials: Repository<Material>,
    @InjectRepository(LessonAttempt) private readonly attempts: Repository<LessonAttempt>,
    @InjectRepository(Assignment) private readonly assignments: Repository<Assignment>,
    @InjectRepository(AssignmentRecipient) private readonly recipients: Repository<AssignmentRecipient>,
    private readonly access: StudentAccessService,
    private readonly classMaterials: ClassMaterialsService,
  ) {}

  // ------------------------------------------------------------ mapping

  attemptView(attempt: LessonAttempt | null | undefined, withAnswers = false) {
    if (!attempt) return null;
    return {
      id: attempt.id,
      materialId: attempt.materialId,
      assignmentId: attempt.assignmentId ?? null,
      status: attempt.status,
      progress: attempt.progress,
      correct: attempt.correct,
      total: attempt.total,
      scorePercent: attempt.scorePercent ?? null,
      grade: attempt.grade ?? null,
      feedback: attempt.feedback ?? null,
      reviewedAt: attempt.reviewedAt ?? null,
      completedAt: attempt.completedAt ?? null,
      startedAt: attempt.startedAt,
      updatedAt: attempt.updatedAt,
      currentSection: attempt.currentSection,
      attemptNumber: attempt.attemptNumber ?? 1,
      // The final result is shown only once the teacher finished the review.
      finalScore: attempt.status === AttemptStatus.REVIEWED ? attempt.finalScore ?? null : null,
      ...(withAnswers ? { answers: attempt.answers ?? {}, visited: attempt.visited ?? [] } : {}),
    };
  }

  /** Everything the player needs. Lesson materials carry sections; others their text, link or file. */
  materialView(material: Material) {
    const base = materialCard(material);
    // Homework sections are given to students as assignments, not shown with the lesson.
    if (material.kind === MaterialKind.LESSON) return { ...base, sections: lessonSections(material.content) };
    return {
      ...base,
      content: material.kind === MaterialKind.LINK ? material.url ?? '' : material.body ?? '',
      fileName: (material.content?.fileName as string | undefined) ?? undefined,
    };
  }

  private async loadMaterial(id: string) {
    assertUuid(id, 'Material');
    const material = await this.materials.findOne({ where: { id } });
    if (!material) throw new NotFoundException('Material not found');
    return material;
  }

  private rescore(attempt: LessonAttempt, material: Material) {
    if (material.kind !== MaterialKind.LESSON) {
      attempt.progress = attempt.status === AttemptStatus.IN_PROGRESS ? attempt.progress : 100;
      attempt.correct = 0;
      attempt.total = 0;
      attempt.scorePercent = null;
      return;
    }
    const result = scoreLesson({ sections: lessonSections(material.content) }, attempt.answers ?? {}, attempt.visited ?? []);
    attempt.progress = result.progress;
    attempt.correct = result.correct;
    attempt.total = result.total;
    attempt.scorePercent = result.scorePercent;
  }

  // ------------------------------------------------------------ student: lessons

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async listLessons(userId: string): Promise<Array<Record<string, any>>> {
    const groups = await this.access.studentGroups(userId);
    const groupById = new Map(groups.map((group) => [group.id, group]));
    const items = await this.classMaterials.itemsFor(groups.map((group) => group.id), false);
    const byId = new Map<string, Record<string, unknown> & { classes: Array<{ id: string; name: string }> }>();
    for (const item of items) {
      const id = String(item.id);
      const group = groupById.get(String(item.classId));
      const entry = byId.get(id) ?? { ...item, classes: [], teacherName: group?.teacherName ?? '' };
      if (group && !entry.classes.some((cls) => cls.id === group.id)) entry.classes.push({ id: group.id, name: group.name });
      byId.set(id, entry);
    }
    const ids = [...byId.keys()];
    const attempts = ids.length
      ? await this.attempts.find({ where: { studentId: userId, materialId: In(ids), assignmentId: IsNull() } })
      : [];
    const attemptByMaterial = new Map(attempts.map((attempt) => [attempt.materialId, attempt]));
    return ids.map((id) => {
      const entry = byId.get(id)!;
      delete (entry as Record<string, unknown>).classId;
      return { ...entry, attempt: this.attemptView(attemptByMaterial.get(id)) };
    });
  }

  async getLesson(userId: string, materialId: string) {
    const material = await this.loadMaterial(materialId);
    await this.access.assertStudentMaterial(userId, material.id);
    const attempt = await this.attempts.findOne({
      where: { studentId: userId, materialId: material.id, assignmentId: IsNull() },
    });
    return { material: this.materialView(material), attempt: this.attemptView(attempt, true) };
  }

  async startLesson(userId: string, materialId: string) {
    const material = await this.loadMaterial(materialId);
    await this.access.assertStudentMaterial(userId, material.id);
    let attempt = await this.attempts.findOne({
      where: { studentId: userId, materialId: material.id, assignmentId: IsNull() },
    });
    if (!attempt) {
      attempt = this.attempts.create({
        studentId: userId,
        materialId: material.id,
        assignmentId: null,
        answers: {},
        visited: [],
        status: AttemptStatus.IN_PROGRESS,
      });
      // Text, link and file materials are done once they were opened.
      if (material.kind !== MaterialKind.LESSON) {
        attempt.status = AttemptStatus.COMPLETED;
        attempt.progress = 100;
        attempt.completedAt = new Date();
      }
      try {
        attempt = await this.attempts.save(attempt);
      } catch {
        // Two tabs opened the lesson at once: use the row the other one made.
        attempt = await this.attempts.findOneOrFail({
          where: { studentId: userId, materialId: material.id, assignmentId: IsNull() },
        });
      }
      await this.access.recordActivity(userId);
    }
    return this.attemptView(attempt, true);
  }

  private async ownAttempt(userId: string, attemptId: string) {
    assertUuid(attemptId, 'Attempt');
    const attempt = await this.attempts.findOne({ where: { id: attemptId, studentId: userId } });
    if (!attempt) throw new NotFoundException('Attempt not found');
    return attempt;
  }

  /** Autosave from the player. Only while the attempt is open. */
  async saveProgress(
    userId: string,
    attemptId: string,
    input: { answers?: Record<string, unknown>; visited?: string[]; currentSection?: number; activeSeconds?: number },
  ) {
    const attempt = await this.ownAttempt(userId, attemptId);
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      throw new ConflictException('This work was already finished and cannot be changed.');
    }
    let content: unknown;
    let assignment: Assignment | null = null;
    if (attempt.assignmentId) {
      assignment = await this.assertAssignmentVisible(userId, attempt.assignmentId);
      const material = await this.materials.findOne({ where: { id: attempt.materialId } });
      content = this.assignmentContent(assignment, material);
    } else {
      const material = await this.loadMaterial(attempt.materialId);
      await this.access.assertStudentMaterial(userId, material.id);
      content = { sections: lessonSections(material.content) };
    }

    if (input.answers !== undefined) {
      if (!input.answers || typeof input.answers !== 'object' || Array.isArray(input.answers)) {
        throw new BadRequestException('Answers must be an object');
      }
      if (JSON.stringify(input.answers).length > MAX_ANSWERS_BYTES) {
        throw new BadRequestException('Answers are too large. Record a shorter answer.');
      }
      // Keep only answers to exercises of this work, and note when each one changed.
      const ids = this.exerciseIds(content);
      const next = Object.fromEntries(Object.entries(input.answers).filter(([key]) => ids.has(key)));
      const times = { ...(attempt.answerTimes ?? {}) };
      const now = new Date().toISOString();
      for (const [key, value] of Object.entries(next)) {
        if (JSON.stringify(value) !== JSON.stringify((attempt.answers ?? {})[key])) times[key] = now;
      }
      attempt.answers = next;
      attempt.answerTimes = times;
    }
    if (Array.isArray(input.visited)) {
      const sectionIds = new Set(sectionsOf(content).map((section) => String(section.id)));
      attempt.visited = [...new Set(input.visited.map(String).filter((id) => sectionIds.has(id)))];
    }
    if (Number.isInteger(input.currentSection) && Number(input.currentSection) >= 0) {
      attempt.currentSection = Number(input.currentSection);
    }
    // Time on task, sent by the player as seconds since its last save (capped against bad clocks).
    const spent = Math.floor(Number(input.activeSeconds));
    if (Number.isFinite(spent) && spent > 0) attempt.activeSeconds = (attempt.activeSeconds ?? 0) + Math.min(spent, 300);
    attempt.lastActivityAt = new Date();
    if (assignment) this.scoreAttempt(attempt, content);
    else {
      const material = await this.loadMaterial(attempt.materialId);
      this.rescore(attempt, material);
    }
    const saved = await this.attempts.save(attempt);
    await this.access.recordActivity(userId);
    return this.attemptView(saved);
  }

  async completeLesson(userId: string, attemptId: string) {
    const attempt = await this.ownAttempt(userId, attemptId);
    if (attempt.assignmentId) throw new BadRequestException('Send an assignment with "Submit for review".');
    const material = await this.loadMaterial(attempt.materialId);
    await this.access.assertStudentMaterial(userId, material.id);
    if (attempt.status === AttemptStatus.IN_PROGRESS) {
      // Opening every section counts as having seen it.
      attempt.visited = lessonSections(material.content).map((section) => String(section.id));
      this.rescore(attempt, material);
      attempt.status = AttemptStatus.COMPLETED;
      attempt.completedAt = new Date();
      await this.attempts.save(attempt);
      await this.access.recordActivity(userId, 2);
    }
    return this.attemptView(attempt, true);
  }

  async restartLesson(userId: string, attemptId: string) {
    const attempt = await this.ownAttempt(userId, attemptId);
    if (attempt.assignmentId) throw new BadRequestException('Assignments cannot be restarted.');
    const material = await this.loadMaterial(attempt.materialId);
    await this.access.assertStudentMaterial(userId, material.id);
    attempt.answers = {};
    attempt.visited = [];
    attempt.currentSection = 0;
    attempt.status = AttemptStatus.IN_PROGRESS;
    attempt.completedAt = null;
    attempt.progress = 0;
    this.rescore(attempt, material);
    await this.attempts.save(attempt);
    return this.attemptView(attempt, true);
  }

  // ------------------------------------------------------------ assignments: shared

  /** What an assignment gives: its Homework snapshot, or (older assignments) the whole lesson. */
  private assignmentContent(assignment: Assignment, material?: Material | null) {
    if (assignment.content && Array.isArray((assignment.content as { sections?: unknown }).sections)) return assignment.content;
    return { sections: lessonSections(material?.content) };
  }

  private exerciseIds(content: unknown) {
    return new Set(
      sectionsOf(content).flatMap((section) =>
        (Array.isArray(section.exercises) ? (section.exercises as Array<{ id?: unknown }>) : []).map((exercise) => String(exercise?.id)),
      ),
    );
  }

  private scoreAttempt(attempt: LessonAttempt, content: unknown) {
    const result = scoreLesson(content, attempt.answers ?? {}, attempt.visited ?? [], { gradeAll: true });
    attempt.progress = result.progress;
    attempt.correct = result.correct;
    attempt.total = result.total;
    attempt.scorePercent = result.scorePercent;
    return result;
  }

  /** Latest attempt per student (highest attempt number). */
  private latestByStudent(attempts: LessonAttempt[]) {
    const map = new Map<string, LessonAttempt>();
    for (const attempt of attempts) {
      const current = map.get(attempt.studentId);
      if (!current || attempt.attemptNumber > current.attemptNumber) map.set(attempt.studentId, attempt);
    }
    return map;
  }

  private attemptCounts(attempts: LessonAttempt[]) {
    const map = new Map<string, number>();
    for (const attempt of attempts) map.set(attempt.studentId, (map.get(attempt.studentId) ?? 0) + 1);
    return map;
  }

  /** May the student start one more attempt? */
  private canRetry(assignment: Assignment, latest: LessonAttempt | null | undefined, count: number) {
    const settings = assignmentSettings(assignment);
    if (!latest || latest.status === AttemptStatus.IN_PROGRESS) return false;
    if (!settings.allowRetry) return false;
    return settings.maxAttempts === 0 || count < settings.maxAttempts;
  }

  /** Correct answers are shown to the student only when the teacher's settings allow it. */
  private revealAnswers(assignment: Assignment, attempt: LessonAttempt | null | undefined) {
    if (!attempt || attempt.status === AttemptStatus.IN_PROGRESS) return false;
    const { showAnswers } = assignmentSettings(assignment);
    if (showAnswers === 'never') return false;
    if (showAnswers === 'after_review') return attempt.status === AttemptStatus.REVIEWED;
    return true;
  }

  private async recipientIds(assignment: Assignment) {
    if (assignment.audience !== 'students') {
      return (await this.access.groupMembers(assignment.groupId)).map((member) => member.id);
    }
    const rows = await this.recipients.find({ where: { assignmentId: assignment.id } });
    return rows.map((row) => row.studentId);
  }

  // ------------------------------------------------------------ student: assignments

  private async assertAssignmentVisible(userId: string, assignmentId: string) {
    assertUuid(assignmentId, 'Assignment');
    const groupIds = await this.access.studentGroupIds(userId);
    const assignment = await this.assignments.findOne({ where: { id: assignmentId } });
    if (!assignment || !groupIds.includes(assignment.groupId)) throw new NotFoundException('Assignment not found');
    if (assignment.audience === 'students') {
      const chosen = await this.recipients.findOne({ where: { assignmentId: assignment.id, studentId: userId } });
      if (!chosen) throw new NotFoundException('Assignment not found');
    }
    return assignment;
  }

  async listStudentAssignments(userId: string) {
    const groups = await this.access.studentGroups(userId);
    if (!groups.length) return [];
    const groupById = new Map(groups.map((group) => [group.id, group]));
    const items = (
      await this.assignments.find({
        where: { groupId: In(groups.map((group) => group.id)) },
        relations: { material: true },
        order: { createdAt: 'DESC' },
      })
    );
    const partial = items.filter((item) => item.audience === 'students');
    const chosen = partial.length
      ? new Set(
          (await this.recipients.find({ where: { studentId: userId, assignmentId: In(partial.map((item) => item.id)) } })).map(
            (row) => row.assignmentId,
          ),
        )
      : new Set<string>();
    const visible = items.filter((item) => item.audience !== 'students' || chosen.has(item.id));
    const attempts = visible.length
      ? await this.attempts.find({ where: { studentId: userId, assignmentId: In(visible.map((item) => item.id)) } })
      : [];
    const now = new Date();
    return visible.map((item) => {
      const own = attempts.filter((attempt) => attempt.assignmentId === item.id);
      const latest = this.latestByStudent(own).get(userId) ?? null;
      return this.assignmentView(item, groupById.get(item.groupId)!, latest, own.length, now);
    });
  }

  private assignmentView(
    item: Assignment,
    group: { id: string; name: string; teacherName: string },
    attempt: LessonAttempt | null,
    attemptCount = attempt ? 1 : 0,
    now = new Date(),
  ) {
    const state = assignmentState(item, attempt, now);
    const content = this.assignmentContent(item, item.material);
    const exerciseCount = sectionsOf(content).reduce(
      (sum, section) => sum + (Array.isArray(section.exercises) ? section.exercises.length : 0),
      0,
    );
    return {
      id: item.id,
      title: item.title,
      instructions: item.instructions ?? '',
      dueAt: item.dueAt ?? null,
      createdAt: item.createdAt,
      classId: group.id,
      className: group.name,
      teacherName: group.teacherName,
      material: item.material ? materialCard(item.material) : null,
      sectionTitle: item.sectionTitle ?? null,
      exerciseCount,
      settings: assignmentSettings(item),
      state,
      late: Boolean(item.dueAt && attempt?.completedAt && attempt.completedAt > item.dueAt),
      attemptCount,
      canRetry: this.canRetry(item, attempt, attemptCount),
      attempt: this.attemptView(attempt),
    };
  }

  async getStudentAssignment(userId: string, assignmentId: string) {
    const assignment = await this.assertAssignmentVisible(userId, assignmentId);
    const group = await this.access.studentGroup(userId, assignment.groupId);
    const material = await this.materials.findOne({ where: { id: assignment.materialId } });
    assignment.material = material ?? undefined;
    const own = await this.attempts.find({
      where: { studentId: userId, assignmentId: assignment.id },
      order: { attemptNumber: 'ASC' },
    });
    const attempt = own[own.length - 1] ?? null;
    const content = this.assignmentContent(assignment, material);
    const reveal = this.revealAnswers(assignment, attempt);
    const reviewed = attempt?.status === AttemptStatus.REVIEWED;
    const result = attempt ? scoreLesson(content, attempt.answers ?? {}, attempt.visited ?? [], { gradeAll: true }) : null;
    return {
      ...this.assignmentView(assignment, group, attempt, own.length),
      material: material ? { ...materialCard(material), sections: sectionsOf(content) } : null,
      reveal,
      attempt: attempt
        ? {
            ...this.attemptView(attempt, true),
            // Teacher's notes per exercise reach the student once the work is reviewed.
            manualReviews: reviewed ? attempt.manualReviews ?? {} : {},
            exercises: result?.exercises ?? [],
          }
        : null,
      attempts: own.map((item) => ({
        id: item.id,
        number: item.attemptNumber,
        status: item.status,
        scorePercent: item.scorePercent ?? null,
        finalScore: item.status === AttemptStatus.REVIEWED ? item.finalScore ?? null : null,
        completedAt: item.completedAt ?? null,
      })),
    };
  }

  async startAssignment(userId: string, assignmentId: string) {
    const assignment = await this.assertAssignmentVisible(userId, assignmentId);
    const own = await this.attempts.find({ where: { studentId: userId, assignmentId: assignment.id } });
    let attempt = this.latestByStudent(own).get(userId) ?? null;
    if (!attempt) attempt = await this.createAttempt(userId, assignment, 1);
    return this.attemptView(attempt, true);
  }

  /** A new attempt after a submitted one, when the teacher allows more attempts. */
  async retryAssignment(userId: string, assignmentId: string) {
    const assignment = await this.assertAssignmentVisible(userId, assignmentId);
    const own = await this.attempts.find({ where: { studentId: userId, assignmentId: assignment.id } });
    const latest = this.latestByStudent(own).get(userId) ?? null;
    if (!this.canRetry(assignment, latest, own.length)) {
      throw new ForbiddenException('Another attempt is not allowed for this assignment.');
    }
    await this.createAttempt(userId, assignment, (latest?.attemptNumber ?? 0) + 1);
    return this.getStudentAssignment(userId, assignmentId);
  }

  private async createAttempt(userId: string, assignment: Assignment, attemptNumber: number) {
    let attempt: LessonAttempt;
    try {
      attempt = await this.attempts.save(
        this.attempts.create({
          studentId: userId,
          materialId: assignment.materialId,
          assignmentId: assignment.id,
          attemptNumber,
          answers: {},
          visited: [],
          answerTimes: {},
          manualReviews: {},
          lastActivityAt: new Date(),
          status: AttemptStatus.IN_PROGRESS,
        }),
      );
    } catch {
      // Opened in two tabs at once: use the row the other one made.
      attempt = await this.attempts.findOneOrFail({ where: { studentId: userId, assignmentId: assignment.id, attemptNumber } });
    }
    await this.access.recordActivity(userId);
    return attempt;
  }

  async submitAssignment(userId: string, assignmentId: string) {
    const assignment = await this.assertAssignmentVisible(userId, assignmentId);
    const own = await this.attempts.find({ where: { studentId: userId, assignmentId: assignment.id } });
    const attempt = this.latestByStudent(own).get(userId);
    if (!attempt) throw new BadRequestException('Open the assignment and answer it first.');
    if (attempt.status !== AttemptStatus.IN_PROGRESS) throw new ConflictException('This assignment was already submitted.');
    const material = await this.materials.findOne({ where: { id: attempt.materialId } });
    this.scoreAttempt(attempt, this.assignmentContent(assignment, material));
    attempt.status = AttemptStatus.SUBMITTED;
    attempt.completedAt = new Date();
    attempt.lastActivityAt = new Date();
    await this.attempts.save(attempt);
    await this.access.recordActivity(userId, 2);
    return this.getStudentAssignment(userId, assignmentId);
  }

  // ------------------------------------------------------------ teacher: assignments

  private async ownAssignment(teacherId: string, assignmentId: string) {
    assertUuid(assignmentId, 'Assignment');
    const assignment = await this.assignments.findOne({ where: { id: assignmentId, teacherId }, relations: { material: true } });
    if (!assignment) throw new NotFoundException('Assignment not found');
    // The class must still be the teacher's.
    await this.access.teacherGroup(teacherId, assignment.groupId);
    return assignment;
  }

  /** The teacher's classes with their students, for the Assign Homework dialog. */
  async teacherClasses(teacherId: string) {
    const groups = await this.access.teacherGroups(teacherId);
    return Promise.all(
      groups.map(async (group) => ({ id: group.id, name: group.name, students: await this.access.groupMembers(group.id) })),
    );
  }

  /** One row per student who got the assignment: state, progress, results and times. */
  private async progressRows(assignment: Assignment) {
    const studentIds = await this.recipientIds(assignment);
    const members = await this.access.groupMembers(assignment.groupId);
    const memberById = new Map(members.map((member) => [member.id, member]));
    const attempts = await this.attempts.find({ where: { assignmentId: assignment.id } });
    const latest = this.latestByStudent(attempts);
    const counts = this.attemptCounts(attempts);
    const content = this.assignmentContent(assignment, assignment.material);
    const now = new Date();
    return studentIds
      .map((id) => {
        const student = memberById.get(id) ?? { id, name: 'Former student', avatarUrl: null };
        const attempt = latest.get(id) ?? null;
        const result = attempt ? scoreLesson(content, attempt.answers ?? {}, attempt.visited ?? [], { gradeAll: true }) : null;
        const pending = attempt && result ? pendingManual(result, attempt.manualReviews ?? {}).length : 0;
        let review: 'not_submitted' | 'needs_review' | 'partly_reviewed' | 'reviewed' = 'not_submitted';
        if (attempt?.status === AttemptStatus.REVIEWED) review = 'reviewed';
        else if (attempt?.status === AttemptStatus.SUBMITTED) {
          review = Object.keys(attempt.manualReviews ?? {}).length || attempt.grade || attempt.feedback ? 'partly_reviewed' : 'needs_review';
        }
        return {
          student,
          state: assignmentState(assignment, attempt, now),
          review,
          pendingManual: pending,
          late: Boolean(assignment.dueAt && attempt?.completedAt && attempt.completedAt > assignment.dueAt),
          attemptCount: counts.get(id) ?? 0,
          progress: attempt?.progress ?? 0,
          exercisesDone: result ? result.exercises.filter((exercise) => exercise.state === 'done' || exercise.state === 'viewed').length : 0,
          exercisesTotal: result ? result.exerciseCount : sectionsOf(content).reduce((sum, section) => sum + (Array.isArray(section.exercises) ? section.exercises.length : 0), 0),
          correct: attempt?.correct ?? 0,
          total: attempt?.total ?? 0,
          scorePercent: attempt?.scorePercent ?? null,
          finalScore: attempt?.status === AttemptStatus.REVIEWED ? attempt.finalScore ?? null : null,
          grade: attempt?.grade ?? null,
          startedAt: attempt?.startedAt ?? null,
          lastActivityAt: attempt?.lastActivityAt ?? attempt?.updatedAt ?? null,
          submittedAt: attempt?.status === AttemptStatus.IN_PROGRESS ? null : attempt?.completedAt ?? null,
          activeSeconds: attempt?.activeSeconds ?? 0,
          attemptId: attempt?.id ?? null,
          attemptStatus: attempt?.status ?? null,
        };
      })
      .sort((a, b) => a.student.name.localeCompare(b.student.name));
  }

  private statsOf(rows: Array<{ state: AssignmentState; review: string }>) {
    const count = (state: AssignmentState) => rows.filter((row) => row.state === state).length;
    return {
      total: rows.length,
      notStarted: count('not_started'),
      inProgress: count('in_progress'),
      submitted: count('submitted'),
      reviewed: count('reviewed'),
      overdue: count('overdue'),
      needsReview: rows.filter((row) => row.review === 'needs_review' || row.review === 'partly_reviewed').length,
    };
  }

  private teacherView(item: Assignment, className: string, rows: Awaited<ReturnType<LearningService['progressRows']>>) {
    return {
      id: item.id,
      title: item.title,
      instructions: item.instructions ?? '',
      dueAt: item.dueAt ?? null,
      createdAt: item.createdAt,
      classId: item.groupId,
      className,
      material: item.material ? materialCard(item.material) : null,
      sectionId: item.sectionId ?? null,
      sectionTitle: item.sectionTitle ?? null,
      audience: item.audience === 'students' ? 'students' : 'class',
      settings: assignmentSettings(item),
      materialVersion: item.materialVersion ?? null,
      materialChanged: Boolean(
        item.material && item.materialVersion && item.material.updatedAt && item.material.updatedAt.getTime() > item.materialVersion.getTime(),
      ),
      stats: this.statsOf(rows),
      // Kept for the class tab badges.
      students: rows.length,
      submitted: rows.filter((row) => row.state === 'submitted').length,
      reviewed: rows.filter((row) => row.state === 'reviewed').length,
    };
  }

  async teacherList(teacherId: string, filter: { classId?: string; materialId?: string } = {}) {
    const groups = await this.access.teacherGroups(teacherId);
    const allowed = filter.classId ? groups.filter((group) => group.id === filter.classId) : groups;
    if (filter.classId && !allowed.length) throw new NotFoundException('Class not found');
    if (!allowed.length) return [];
    const where: Record<string, unknown> = { teacherId, groupId: In(allowed.map((group) => group.id)) };
    if (filter.materialId) {
      assertUuid(filter.materialId, 'Material');
      where.materialId = filter.materialId;
    }
    const items = await this.assignments.find({ where, relations: { material: true }, order: { createdAt: 'DESC' } });
    const groupName = new Map(allowed.map((group) => [group.id, group.name]));
    const result = [];
    for (const item of items) result.push(this.teacherView(item, groupName.get(item.groupId) ?? '', await this.progressRows(item)));
    return result;
  }

  /** Homework Progress: the assignment, its numbers and every student's row. */
  async teacherProgress(teacherId: string, assignmentId: string) {
    const assignment = await this.ownAssignment(teacherId, assignmentId);
    const group = await this.access.teacherGroup(teacherId, assignment.groupId);
    const rows = await this.progressRows(assignment);
    return { ...this.teacherView(assignment, group.name, rows), rows };
  }

  private parseDue(value: unknown) {
    if (value === null || value === '') return null;
    if (value === undefined) return undefined;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Enter a valid due date.');
    return date;
  }

  private parseSettings(input: object | undefined, base: Record<string, unknown> = {}) {
    const merged = { ...assignmentSettings({ settings: base } as Assignment), ...(input ?? {}) } as Record<string, unknown>;
    const showAnswers = ['after_submit', 'after_review', 'never'].includes(String(merged.showAnswers))
      ? String(merged.showAnswers)
      : 'after_submit';
    const allowRetry = Boolean(merged.allowRetry);
    let maxAttempts = Math.floor(Number(merged.maxAttempts));
    if (!Number.isFinite(maxAttempts) || maxAttempts < 0) maxAttempts = 1;
    if (maxAttempts > 20) maxAttempts = 20;
    if (!allowRetry) maxAttempts = 1;
    return { allowRetry, maxAttempts, showAnswers };
  }

  async teacherCreate(
    teacherId: string,
    input: {
      classId: string;
      materialId: string;
      sectionId?: string;
      studentIds?: string[];
      title?: string;
      instructions?: string;
      dueAt?: string | null;
      settings?: object;
    },
  ) {
    assertUuid(input.classId, 'Class');
    await this.access.teacherGroup(teacherId, input.classId);
    const material = await this.loadMaterial(input.materialId);
    if (material.ownerId !== teacherId || material.scope !== MaterialScope.PERSONAL) {
      throw new ForbiddenException('Choose one of your materials.');
    }
    if (material.kind !== MaterialKind.LESSON) throw new BadRequestException('Only lessons from Material Builder can be assigned.');
    const section = sectionsOf(material.content).find((item) => String(item.id) === String(input.sectionId ?? ''));
    if (!section) throw new BadRequestException('Choose a Homework section of this material.');
    if (section.kind !== 'homework') throw new BadRequestException('Only Homework sections can be assigned.');
    const exercises = Array.isArray(section.exercises) ? section.exercises : [];
    if (!exercises.length) throw new BadRequestException('This Homework section is empty. Add exercises first.');

    let studentIds: string[] = [];
    if (Array.isArray(input.studentIds) && input.studentIds.length) {
      const members = new Set((await this.access.groupMembers(input.classId)).map((member) => member.id));
      studentIds = [...new Set(input.studentIds.map(String))];
      if (studentIds.some((id) => !members.has(id))) throw new ForbiddenException('Choose students of this class.');
    }

    const sectionTitle = String(section.title ?? '').trim() || 'Homework';
    const title = (input.title ?? '').trim() || `${material.title} · ${sectionTitle}`;
    const saved = await this.assignments.manager.transaction(async (manager) => {
      const assignment = await manager.save(
        manager.create(Assignment, {
          teacherId,
          groupId: input.classId,
          materialId: material.id,
          sectionId: String(section.id),
          sectionTitle: sectionTitle.slice(0, 300),
          // A copy of the section as it is now: later edits of the material do not change given homework.
          content: { sections: [JSON.parse(JSON.stringify(section))] },
          materialVersion: material.updatedAt ?? new Date(),
          audience: studentIds.length ? 'students' : 'class',
          settings: this.parseSettings(input.settings),
          title: title.slice(0, 200),
          instructions: input.instructions?.trim() || null,
          dueAt: this.parseDue(input.dueAt) ?? null,
        }),
      );
      if (studentIds.length) {
        await manager.save(
          studentIds.map((studentId) => manager.create(AssignmentRecipient, { assignmentId: assignment.id, studentId })),
        );
      }
      return assignment;
    });
    return this.teacherProgress(teacherId, saved.id);
  }

  async teacherUpdate(
    teacherId: string,
    assignmentId: string,
    input: { title?: string; instructions?: string; dueAt?: string | null; settings?: object },
  ) {
    const assignment = await this.ownAssignment(teacherId, assignmentId);
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new BadRequestException('Enter a title.');
      assignment.title = title.slice(0, 200);
    }
    if (input.instructions !== undefined) assignment.instructions = input.instructions.trim() || null;
    const due = this.parseDue(input.dueAt);
    if (due !== undefined) assignment.dueAt = due;
    if (input.settings !== undefined) assignment.settings = this.parseSettings(input.settings, assignment.settings);
    await this.assignments.save(assignment);
    return this.teacherProgress(teacherId, assignment.id);
  }

  async teacherRemove(teacherId: string, assignmentId: string) {
    const assignment = await this.ownAssignment(teacherId, assignmentId);
    await this.assignments.delete({ id: assignment.id });
    return { deleted: true };
  }

  /** Kept for the class tab: same rows as Homework Progress. */
  async teacherSubmissions(teacherId: string, assignmentId: string) {
    return (await this.teacherProgress(teacherId, assignmentId)).rows;
  }

  /** One student's work: every exercise with answers, auto results and the teacher's assessment. */
  async teacherSubmission(teacherId: string, assignmentId: string, attemptId: string) {
    const assignment = await this.ownAssignment(teacherId, assignmentId);
    assertUuid(attemptId, 'Submission');
    const attempt = await this.attempts.findOne({ where: { id: attemptId, assignmentId: assignment.id } });
    if (!attempt) throw new NotFoundException('Submission not found');
    const student = (await this.access.query<Record<string, string | null>>(
      'SELECT id, "displayName", "firstName", "lastName", email, "avatarUrl" FROM users WHERE id = $1',
      [attempt.studentId],
    ))[0];
    const content = this.assignmentContent(assignment, assignment.material);
    const result = scoreLesson(content, attempt.answers ?? {}, attempt.visited ?? [], { gradeAll: true });
    const all = await this.attempts.find({
      where: { assignmentId: assignment.id, studentId: attempt.studentId },
      order: { attemptNumber: 'ASC' },
    });
    return {
      assignment: {
        id: assignment.id,
        title: assignment.title,
        sectionTitle: assignment.sectionTitle ?? null,
        dueAt: assignment.dueAt ?? null,
        settings: assignmentSettings(assignment),
      },
      student: {
        id: attempt.studentId,
        name: student ? personName(student) : 'Student',
        avatarUrl: student?.avatarUrl ?? null,
      },
      state: assignmentState(assignment, attempt),
      late: Boolean(assignment.dueAt && attempt.completedAt && attempt.completedAt > assignment.dueAt),
      material: { ...(assignment.material ? materialCard(assignment.material) : {}), sections: sectionsOf(content) },
      attempt: {
        ...this.attemptView(attempt, true),
        attemptNumber: attempt.attemptNumber,
        activeSeconds: attempt.activeSeconds ?? 0,
        lastActivityAt: attempt.lastActivityAt ?? attempt.updatedAt,
        answerTimes: attempt.answerTimes ?? {},
        manualReviews: attempt.manualReviews ?? {},
        finalScore: attempt.finalScore ?? null,
      },
      exercises: result.exercises,
      pendingManual: pendingManual(result, attempt.manualReviews ?? {}).map((exercise) => exercise.id),
      previewScore: finalScore(result, attempt.manualReviews ?? {}),
      attempts: all.map((item) => ({ id: item.id, number: item.attemptNumber, status: item.status, completedAt: item.completedAt ?? null })),
    };
  }

  /**
   * Saves the teacher's assessment. Scores and comments per exercise can be saved
   * as a draft; `complete` marks the work Reviewed, which needs a score for every
   * writing and speaking exercise.
   */
  async teacherReview(
    teacherId: string,
    assignmentId: string,
    attemptId: string,
    input: { grade?: string; feedback?: string; reviews?: Record<string, { score?: number | null; comment?: string }>; complete?: boolean },
  ) {
    const assignment = await this.ownAssignment(teacherId, assignmentId);
    assertUuid(attemptId, 'Submission');
    const attempt = await this.attempts.findOne({ where: { id: attemptId, assignmentId: assignment.id } });
    if (!attempt) throw new NotFoundException('Submission not found');
    if (attempt.status !== AttemptStatus.SUBMITTED && attempt.status !== AttemptStatus.REVIEWED) {
      throw new BadRequestException('The student has not submitted this assignment yet.');
    }
    const content = this.assignmentContent(assignment, assignment.material);
    const ids = this.exerciseIds(content);
    const reviews = { ...(attempt.manualReviews ?? {}) } as Record<string, unknown>;
    for (const [id, value] of Object.entries(input.reviews ?? {})) {
      if (!ids.has(id) || !value || typeof value !== 'object') continue;
      const comment = String(value.comment ?? '').trim().slice(0, 4000);
      const raw = value.score;
      const score = raw === null || raw === undefined || (raw as unknown) === '' ? null : Math.round(Number(raw));
      if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) {
        throw new BadRequestException('Scores are from 0 to 100.');
      }
      if (score === null && !comment) delete reviews[id];
      else reviews[id] = { score, comment };
    }
    attempt.manualReviews = reviews;
    if (input.grade !== undefined) attempt.grade = input.grade.trim().slice(0, 40) || null;
    if (input.feedback !== undefined) attempt.feedback = input.feedback.trim() || null;

    const result = this.scoreAttempt(attempt, content);
    const pending = pendingManual(result, reviews);
    if (input.complete) {
      if (pending.length) {
        throw new BadRequestException(
          `Score every writing and speaking answer first (${pending.length} left).`,
        );
      }
      attempt.status = AttemptStatus.REVIEWED;
      attempt.reviewedAt = new Date();
      attempt.reviewedById = teacherId;
      attempt.finalScore = finalScore(result, reviews);
    } else if (attempt.status === AttemptStatus.REVIEWED) {
      // Editing a reviewed work keeps it reviewed only while nothing is left to score.
      if (pending.length) attempt.status = AttemptStatus.SUBMITTED;
      else attempt.finalScore = finalScore(result, reviews);
    }
    await this.attempts.save(attempt);
    return this.teacherSubmission(teacherId, assignmentId, attemptId);
  }

  /** Lets the student change and resend the work. */
  async teacherReturn(teacherId: string, assignmentId: string, attemptId: string) {
    const assignment = await this.ownAssignment(teacherId, assignmentId);
    assertUuid(attemptId, 'Submission');
    const attempt = await this.attempts.findOne({ where: { id: attemptId, assignmentId: assignment.id } });
    if (!attempt) throw new NotFoundException('Submission not found');
    attempt.status = AttemptStatus.IN_PROGRESS;
    attempt.completedAt = null;
    attempt.reviewedAt = null;
    attempt.finalScore = null;
    await this.attempts.save(attempt);
    return this.teacherSubmission(teacherId, assignmentId, attemptId);
  }

  // ------------------------------------------------------------ dashboard helpers

  async recentAttempts(userId: string, limit = 20) {
    return this.attempts.find({
      where: { studentId: userId },
      relations: { material: true, assignment: true },
      order: { updatedAt: 'DESC' },
      take: limit,
    });
  }
}
