import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Group } from './access.entity.js';
import type { StudentProfile, TeacherProfile } from './profile.entity.js';

export enum LessonType {
  GROUP = 'group',
  INDIVIDUAL = 'individual',
}

export enum OccurrenceStatus {
  SCHEDULED = 'scheduled',
  STARTED = 'started',
  COMPLETED = 'completed',
  CANCELED_BY_TEACHER = 'canceled_by_teacher',
  CANCELED_BY_STUDENT = 'canceled_by_student',
  NO_SHOW_TEACHER = 'no_show_teacher',
  NO_SHOW_STUDENT = 'no_show_student',
  RESCHEDULED = 'rescheduled',
}

@Entity('lessons')
export class Lesson {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @ManyToOne('Group', { nullable: true })
  @JoinColumn()
  group?: Group;

  @ManyToOne('StudentProfile', { nullable: true })
  @JoinColumn()
  student?: StudentProfile;

  @Column({ type: 'enum', enum: LessonType })
  type!: LessonType;

  @Column({ default: 30 })
  durationMin!: number;

  @Column({ nullable: true })
  rrule?: string;

  @Column({ default: 'Europe/Moscow' })
  timezone!: string;

  @Column({ default: true })
  isActive!: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('lesson_occurrences')
export class LessonOccurrence {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Lesson')
  @JoinColumn()
  lesson!: Lesson;

  @Column({ type: 'timestamp' })
  startsAt!: Date;

  @Column({ type: 'timestamp' })
  endsAt!: Date;

  @Column({ default: 30 })
  durationMin!: number;

  @Column({ type: 'enum', enum: OccurrenceStatus, default: OccurrenceStatus.SCHEDULED })
  status!: OccurrenceStatus;

  @Column({ type: 'timestamp', nullable: true })
  actualStart?: Date;

  @Column({ type: 'timestamp', nullable: true })
  actualEnd?: Date;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('participations')
export class Participation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('LessonOccurrence')
  @JoinColumn()
  occurrence!: LessonOccurrence;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @Column({ type: 'timestamp', nullable: true })
  joinedAt?: Date;

  @Column({ type: 'timestamp', nullable: true })
  leftAt?: Date;
}
