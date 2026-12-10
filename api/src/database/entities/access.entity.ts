import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { AccessMode } from './billing.entity.js';
import type { PlanOffer } from './billing.entity.js';
import type { StudentProfile, TeacherProfile } from './profile.entity.js';
import type { User } from './user.entity.js';

export enum EntitlementStatus {
  OFFERED = 'offered',
  ACCEPTED = 'accepted',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  FROZEN = 'frozen',
}

export enum AccessSource {
  PAYMENT = 'payment',
  TEACHER_MANUAL = 'teacher_manual',
}

export enum LessonType {
  INDIVIDUAL = 'individual',
  GROUP = 'group',
  MARATHONS = 'marathons',
}

@Index('UQ_group_name', ['name'], { unique: true })
@Entity('groups')
export class Group {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @Column()
  name!: string;

  @Column({ type: 'enum', enum: LessonType, default: LessonType.GROUP })
  lessonType!: LessonType;

  @Column({ type: 'text', nullable: true })
  image?: string | null;

  @OneToMany('GroupMember', (member: GroupMember) => member.group)
  members?: GroupMember[];

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('group_members')
export class GroupMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Group')
  @JoinColumn()
  group!: Group;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @Column({ default: false })
  keepAfterExpiry!: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  joinedAt!: Date;
}

@Entity('entitlements')
export class Entitlement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @ManyToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @ManyToOne('PlanOffer', { nullable: true })
  @JoinColumn()
  offer?: PlanOffer;

  @Column({ type: 'enum', enum: ['days', 'lessons'], default: 'lessons' })
  mode!: AccessMode;

  @Column({ default: 0 })
  remaining!: number;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt?: Date;

  @Column({
    type: 'enum',
    enum: EntitlementStatus,
    default: EntitlementStatus.OFFERED,
  })
  status!: EntitlementStatus;

  @Column({
    type: 'enum',
    enum: AccessSource,
    default: AccessSource.PAYMENT,
  })
  accessSource!: AccessSource;

  @Column({ default: false })
  frozen!: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('entitlement_events')
export class EntitlementEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Entitlement')
  @JoinColumn()
  entitlement!: Entitlement;

  @ManyToOne('User', { nullable: true })
  @JoinColumn()
  actor?: User;

  @Column({ default: 0 })
  delta!: number;

  @Column()
  reason!: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}
