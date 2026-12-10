import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Group } from './access.entity.js';
import type { Material, Whiteboard } from './content.entity.js';
import type { User } from './user.entity.js';

/**
 * Student Cabinet tables (2026-12-08). Migration:
 * api/src/database/sql/2026-12-08-student-cabinet.sql
 */

/** Materials and boards a teacher picked for a class (was browser storage before). */
@Entity('class_materials')
@Index('UQ_class_materials_material', ['groupId', 'materialId'], {
  unique: true,
  where: `"materialId" IS NOT NULL`,
})
@Index('UQ_class_materials_board', ['groupId', 'boardId'], {
  unique: true,
  where: `"boardId" IS NOT NULL`,
})
export class ClassMaterial {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Group', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'groupId' })
  group?: Group;

  @Column({ type: 'uuid' })
  groupId!: string;

  @ManyToOne('Material', { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'materialId' })
  material?: Material | null;

  @Column({ type: 'uuid', nullable: true })
  materialId?: string | null;

  @ManyToOne('Whiteboard', { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'boardId' })
  board?: Whiteboard | null;

  @Column({ type: 'uuid', nullable: true })
  boardId?: string | null;

  @Column({ type: 'int', default: 0 })
  position!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

/** A teacher's schedule (one-time lessons, weekly series, per-day overrides). */
@Entity('teacher_schedules')
export class TeacherSchedule {
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  /** Time zone that weekly series times are written in. */
  @Column({ type: 'varchar', length: 120, default: 'Europe/Moscow' })
  timeZone!: string;

  /** { lessons: [...], series: [...], overrides: {...} } as ScheduleView keeps it. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  data!: Record<string, unknown>;

  /** { start: 'HH:MM', end: 'HH:MM' } working hours. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  settings!: Record<string, unknown>;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}

/** Homework: a lesson material a teacher gives to a class, with a due date and review. */
@Entity('assignments')
@Index('IDX_assignments_group', ['groupId'])
export class Assignment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'teacherId' })
  teacher?: User;

  @Column({ type: 'uuid' })
  teacherId!: string;

  @ManyToOne('Group', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'groupId' })
  group?: Group;

  @Column({ type: 'uuid' })
  groupId!: string;

  @ManyToOne('Material', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'materialId' })
  material?: Material;

  @Column({ type: 'uuid' })
  materialId!: string;

  @Column({ type: 'varchar', length: 200 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  instructions?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  dueAt?: Date | null;

  /** The Homework section of the material this assignment gives (null: the whole lesson, older assignments). */
  @Column({ type: 'varchar', length: 120, nullable: true })
  sectionId?: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  sectionTitle?: string | null;

  /** Snapshot of the assigned sections ({ sections }) taken when it was given: later edits of the material do not change it. */
  @Column({ type: 'jsonb', nullable: true })
  content?: Record<string, unknown> | null;

  /** The material's updatedAt when the snapshot was taken. */
  @Column({ type: 'timestamptz', nullable: true })
  materialVersion?: Date | null;

  /** 'class': every student of the class; 'students': only the rows in assignment_recipients. */
  @Column({ type: 'varchar', length: 16, default: 'class' })
  audience!: string;

  /** { maxAttempts: number (0 = unlimited), allowRetry: boolean, showAnswers: 'after_submit' | 'after_review' | 'never' } */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  settings!: Record<string, unknown>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}

export enum AttemptStatus {
  IN_PROGRESS = 'in_progress',
  /** A lesson the student finished on their own. */
  COMPLETED = 'completed',
  /** An assignment sent to the teacher; answers are locked. */
  SUBMITTED = 'submitted',
  /** An assignment the teacher graded. */
  REVIEWED = 'reviewed',
}

/**
 * A student's answers to one lesson material. Without assignmentId it is the
 * student's own pass through a lesson (one per material); with it, the work
 * on that assignment (one per assignment).
 */
@Entity('lesson_attempts')
@Index('UQ_lesson_attempts_lesson', ['studentId', 'materialId'], {
  unique: true,
  where: `"assignmentId" IS NULL`,
})
@Index('UQ_lesson_attempts_assignment_try', ['studentId', 'assignmentId', 'attemptNumber'], {
  unique: true,
  where: `"assignmentId" IS NOT NULL`,
})
export class LessonAttempt {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student?: User;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne('Material', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'materialId' })
  material?: Material;

  @Column({ type: 'uuid' })
  materialId!: string;

  @ManyToOne('Assignment', { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assignmentId' })
  assignment?: Assignment | null;

  @Column({ type: 'uuid', nullable: true })
  assignmentId?: string | null;

  @Column({ type: 'varchar', length: 16, default: AttemptStatus.IN_PROGRESS })
  status!: AttemptStatus;

  /** 1, 2, ... for homework that allows more than one attempt. */
  @Column({ type: 'int', default: 1 })
  attemptNumber!: number;

  /** Seconds the student spent with the work open (sent by the player while the tab is visible). */
  @Column({ type: 'int', default: 0 })
  activeSeconds!: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastActivityAt?: Date | null;

  /** Per exercise: { answeredAt } – when the student last changed the answer. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  answerTimes!: Record<string, string>;

  /** Teacher's assessment of free answers: { [exerciseId]: { score: 0-100, comment } }. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  manualReviews!: Record<string, unknown>;

  /** Final result 0-100 (auto-checked exercises plus the teacher's scores), once reviewed. */
  @Column({ type: 'int', nullable: true })
  finalScore?: number | null;

  /** { [exerciseId]: { a?: {...}, checked?, text?, submitted?, audio? } } */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  answers!: Record<string, unknown>;

  /** Ids of the sections the student opened. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  visited!: string[];

  @Column({ type: 'int', default: 0 })
  currentSection!: number;

  /** 0-100, share of exercises done. */
  @Column({ type: 'int', default: 0 })
  progress!: number;

  /** Auto-checked items answered correctly / all auto-checked items. */
  @Column({ type: 'int', default: 0 })
  correct!: number;

  @Column({ type: 'int', default: 0 })
  total!: number;

  @Column({ type: 'int', nullable: true })
  scorePercent?: number | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  grade?: string | null;

  @Column({ type: 'text', nullable: true })
  feedback?: string | null;

  @Column({ type: 'uuid', nullable: true })
  reviewedById?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt?: Date | null;

  /** Finished (lesson) or sent for review (assignment). */
  @Column({ type: 'timestamptz', nullable: true })
  completedAt?: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  startedAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}

export enum StudentWordStatus {
  LEARNING = 'learning',
  LEARNED = 'learned',
}

/** A word in a student's personal dictionary, with spaced-repetition state. */
@Entity('student_words')
@Index('UQ_student_words_key', ['studentId', 'wordKey'], { unique: true })
export class StudentWord {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student?: User;

  @Column({ type: 'uuid' })
  studentId!: string;

  @Column({ type: 'varchar', length: 200 })
  word!: string;

  /** Lower-cased, trimmed word used for uniqueness. */
  @Column({ type: 'varchar', length: 200 })
  wordKey!: string;

  @Column({ type: 'text', nullable: true })
  translation?: string | null;

  @Column({ type: 'text', nullable: true })
  meaning?: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  pronunciation?: string | null;

  @Column({ type: 'text', nullable: true })
  imageUrl?: string | null;

  @ManyToOne('Material', { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'materialId' })
  material?: Material | null;

  @Column({ type: 'uuid', nullable: true })
  materialId?: string | null;

  @Column({ type: 'varchar', length: 16, default: StudentWordStatus.LEARNING })
  status!: StudentWordStatus;

  /** Spaced-repetition step, 0 = new. */
  @Column({ type: 'int', default: 0 })
  stage!: number;

  @Column({ type: 'int', default: 0 })
  correctCount!: number;

  @Column({ type: 'int', default: 0 })
  wrongCount!: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastReviewedAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  nextReviewAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  learnedAt?: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

/** Days on which a student studied (for the streak). */
@Entity('student_activity_days')
export class StudentActivityDay {
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  @PrimaryColumn({ type: 'date' })
  day!: string;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ type: 'int', default: 0 })
  actions!: number;
}

/** Students chosen for an assignment given to part of a class. */
@Entity('assignment_recipients')
export class AssignmentRecipient {
  @PrimaryColumn({ type: 'uuid' })
  assignmentId!: string;

  @PrimaryColumn({ type: 'uuid' })
  studentId!: string;

  @ManyToOne('Assignment', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assignmentId' })
  assignment?: Assignment;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student?: User;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
