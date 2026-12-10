import { Injectable } from '@nestjs/common';
import { AttemptStatus } from '../database/entities/student.entity.js';
import { ClassMaterialsService } from './class-materials.service.js';
import { LearningService } from './learning.service.js';
import { ScheduleService } from './schedule.service.js';
import { GroupRow, personName, StudentAccessService } from './student-access.service.js';
import { WordsService } from './words.service.js';

@Injectable()
export class StudentService {
  constructor(
    private readonly access: StudentAccessService,
    private readonly schedule: ScheduleService,
    private readonly classMaterials: ClassMaterialsService,
    private readonly learning: LearningService,
    private readonly words: WordsService,
  ) {}

  /** The class's group chat; created the same way the chat module does when missing. */
  private async conversationId(groupId: string) {
    const found = await this.access.query<{ id: string }>(
      'SELECT id FROM conversations WHERE "groupId" = $1 ORDER BY "createdAt" ASC LIMIT 1',
      [groupId],
    );
    if (found[0]) return found[0].id;
    const created = await this.access.query<{ id: string }>(
      `INSERT INTO conversations (type, "teacherId", "groupId")
       SELECT 'group', g."teacherId", g.id FROM groups g WHERE g.id = $1
       RETURNING id`,
      [groupId],
    );
    return created[0]?.id ?? null;
  }

  /** The student's private chat with the class teacher (created when missing). */
  private async directConversationId(userId: string, groupId: string) {
    const params = [userId, groupId];
    const pair = `
      FROM groups g, student_profiles sp
      WHERE g.id = $2 AND sp."userId" = $1`;
    const find = () =>
      this.access.query<{ id: string }>(
        `SELECT c.id FROM conversations c, (SELECT g."teacherId" AS t, sp.id AS s ${pair}) x
         WHERE c.type = 'direct' AND c."teacherId" = x.t AND c."studentId" = x.s AND c."adminId" IS NULL
         ORDER BY c."createdAt" ASC LIMIT 1`,
        params,
      );
    const found = await find();
    if (found[0]) return found[0].id;
    await this.access.query(
      `INSERT INTO conversations (type, "teacherId", "studentId")
       SELECT 'direct', g."teacherId", sp.id ${pair}
       ON CONFLICT DO NOTHING`,
      params,
    );
    return (await find())[0]?.id ?? null;
  }

  private async classCard(
    group: GroupRow,
    upcoming: Array<{ classId: string; startsAt: string; live: boolean }>,
    userId: string,
  ) {
    const [members, pattern, materials, conversationId, teacherConversationId] = await Promise.all([
      this.access.groupMembers(group.id),
      this.schedule.classPattern(group.teacherUserId, group.id),
      this.classMaterials.itemsFor([group.id], false),
      this.conversationId(group.id),
      this.directConversationId(userId, group.id),
    ]);
    const next = upcoming.find((item) => item.classId === group.id) ?? null;
    return {
      id: group.id,
      name: group.name,
      lessonType: group.lessonType,
      image: group.image,
      teacher: { id: group.teacherUserId, name: group.teacherName, avatarUrl: group.teacherAvatar },
      memberCount: members.length,
      members,
      pattern,
      nextLesson: next,
      materialCount: materials.length,
      conversationId,
      teacherConversationId,
    };
  }

  async classes(userId: string) {
    const groups = await this.access.studentGroups(userId);
    const upcoming = await this.schedule.upcomingForStudent(userId, 14);
    const assignments = await this.learning.listStudentAssignments(userId);
    return Promise.all(
      groups.map(async (group) => {
        const card = await this.classCard(group, upcoming, userId);
        const open = assignments.filter(
          (item) => item.classId === group.id && ['not_started', 'in_progress', 'overdue'].includes(item.state),
        ).length;
        const { members: _members, ...rest } = card;
        return { ...rest, openAssignments: open };
      }),
    );
  }

  async classDetail(userId: string, groupId: string) {
    const group = await this.access.studentGroup(userId, groupId);
    const upcoming = await this.schedule.upcomingForStudent(userId, 21, group.id);
    const card = await this.classCard(group, upcoming, userId);
    const lessons = (await this.learning.listLessons(userId)).filter((item) =>
      (item.classes as Array<{ id: string }>).some((cls) => cls.id === group.id),
    );
    const assignments = (await this.learning.listStudentAssignments(userId)).filter((item) => item.classId === group.id);
    return { ...card, upcoming, lessons, assignments };
  }

  async dashboard(userId: string) {
    const [userRow] = await this.access.query<Record<string, string | null>>(
      'SELECT id, "displayName", "firstName", "lastName", email FROM users WHERE id = $1',
      [userId],
    );
    const [lessons, assignments, upcoming, wordStats, recent] = await Promise.all([
      this.learning.listLessons(userId),
      this.learning.listStudentAssignments(userId),
      this.schedule.upcomingForStudent(userId, 14),
      this.words.stats(userId),
      this.learning.recentAttempts(userId, 30),
    ]);

    const lessonItems = lessons.filter((item) => item.kind === 'lesson');
    const completedLessons = lessonItems.filter((item) => {
      const status = (item.attempt as { status?: string } | null)?.status;
      return status === AttemptStatus.COMPLETED;
    }).length;
    const overall = lessonItems.length
      ? Math.round(
          lessonItems.reduce((sum, item) => sum + Number((item.attempt as { progress?: number } | null)?.progress ?? 0), 0) /
            lessonItems.length,
        )
      : 0;

    const pending = assignments.filter((item) => ['not_started', 'in_progress', 'overdue'].includes(item.state));
    const done = assignments.filter((item) => ['submitted', 'reviewed'].includes(item.state));
    const rank = (state: string) => (state === 'overdue' ? 0 : state === 'in_progress' ? 1 : 2);
    const attention = [
      ...pending.sort((a, b) => {
        const byState = rank(a.state) - rank(b.state);
        if (byState) return byState;
        const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Infinity;
        const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Infinity;
        return aDue - bDue;
      }),
      // Freshly graded work, so the student sees the teacher's comment.
      ...assignments.filter(
        (item) =>
          item.state === 'reviewed' &&
          item.attempt?.reviewedAt &&
          Date.now() - new Date(item.attempt.reviewedAt).getTime() < 7 * 86400000,
      ),
    ].slice(0, 5);

    const current = recent.find((attempt) => attempt.status === AttemptStatus.IN_PROGRESS && attempt.material);
    const continueItem = current
      ? {
          attemptId: current.id,
          materialId: current.materialId,
          assignmentId: current.assignmentId ?? null,
          title: current.assignment?.title ?? current.material!.title,
          materialTitle: current.material!.title,
          image: current.material!.coverUrl ?? null,
          level: current.material!.level ?? null,
          progress: current.progress,
          updatedAt: current.updatedAt,
          href: current.assignmentId ? `/student/assignments/${current.assignmentId}` : `/student/lessons/${current.materialId}`,
        }
      : null;
    // Nothing started yet: suggest the first lesson that was not done.
    const suggestion = !continueItem
      ? lessonItems.find((item) => !(item.attempt as { status?: string } | null)) ?? null
      : null;

    const activity: Array<{ kind: string; title: string; at: Date; detail?: string; href?: string }> = [];
    for (const attempt of recent) {
      if (!attempt.material) continue;
      if (attempt.assignmentId && attempt.reviewedAt) {
        activity.push({
          kind: 'reviewed',
          title: attempt.assignment?.title ?? attempt.material.title,
          at: attempt.reviewedAt,
          detail: attempt.grade ? `Grade: ${attempt.grade}` : 'Teacher left a comment',
          href: `/student/assignments/${attempt.assignmentId}`,
        });
      }
      if (attempt.assignmentId && attempt.completedAt) {
        activity.push({
          kind: 'submitted',
          title: attempt.assignment?.title ?? attempt.material.title,
          at: attempt.completedAt,
          href: `/student/assignments/${attempt.assignmentId}`,
        });
      } else if (!attempt.assignmentId && attempt.completedAt) {
        activity.push({
          kind: 'completed',
          title: attempt.material.title,
          at: attempt.completedAt,
          detail: attempt.scorePercent !== null && attempt.scorePercent !== undefined ? `Score ${attempt.scorePercent}%` : undefined,
          href: `/student/lessons/${attempt.materialId}`,
        });
      } else if (attempt.status === AttemptStatus.IN_PROGRESS && attempt.progress > 0) {
        activity.push({
          kind: 'progress',
          title: attempt.assignment?.title ?? attempt.material.title,
          at: attempt.updatedAt,
          detail: `${attempt.progress}% done`,
          href: attempt.assignmentId ? `/student/assignments/${attempt.assignmentId}` : `/student/lessons/${attempt.materialId}`,
        });
      }
    }
    const learnedWords = await this.access.query<{ day: string; count: string; last: Date }>(
      `SELECT to_char("learnedAt", 'YYYY-MM-DD') AS day, COUNT(*) AS count, MAX("learnedAt") AS last
       FROM student_words WHERE "studentId" = $1 AND "learnedAt" IS NOT NULL
       GROUP BY 1 ORDER BY 1 DESC LIMIT 5`,
      [userId],
    );
    for (const row of learnedWords) {
      const count = Number(row.count);
      activity.push({
        kind: 'words',
        title: `${count} word${count === 1 ? '' : 's'} learned`,
        at: row.last,
        href: '/student/words',
      });
    }
    activity.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    return {
      user: { id: userId, name: userRow ? personName(userRow) : 'Student', firstName: userRow?.firstName ?? null },
      progress: {
        overall,
        lessonsTotal: lessonItems.length,
        lessonsCompleted: completedLessons,
        assignmentsDone: done.length,
        assignmentsPending: pending.length,
        assignmentsOverdue: pending.filter((item) => item.state === 'overdue').length,
      },
      words: wordStats,
      continue: continueItem,
      suggestion: suggestion
        ? { materialId: suggestion.id, title: suggestion.title, image: suggestion.image ?? null, level: suggestion.level ?? null, href: `/student/lessons/${suggestion.id}` }
        : null,
      upcoming: upcoming.slice(0, 4),
      attention,
      activity: activity.slice(0, 6),
    };
  }
}
