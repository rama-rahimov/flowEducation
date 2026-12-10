import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { User } from './user.entity.js';
import type { TeacherPlan } from './billing.entity.js';

export enum SubscriptionStatus {
  TRIAL = 'trial',
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELED = 'canceled',
}

@Entity('teacher_profiles')
export class TeacherProfile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @OneToOne('User', (user: User) => user.teacherProfile)
  @JoinColumn()
  user!: User;

  @Column({ unique: true })
  slug!: string;

  @Column({ type: 'timestamp' })
  trialEndsAt!: Date;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.TRIAL,
  })
  subscriptionStatus!: SubscriptionStatus;

  @ManyToOne('TeacherPlan', { nullable: true })
  @JoinColumn({ name: 'planId' })
  plan?: TeacherPlan;

  @Column({ type: 'timestamp', nullable: true })
  currentPeriodEnd?: Date;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}

@Entity('student_profiles')
export class StudentProfile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @OneToOne('User', (user: User) => user.studentProfile)
  @JoinColumn()
  user!: User;

  @Column({ default: 'Asia/Baku' })
  timezone!: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}
