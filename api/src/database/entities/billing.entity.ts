import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { StudentProfile, TeacherProfile } from './profile.entity.js';
import type { User } from './user.entity.js';

export enum SettlementType {
  PLATFORM = 'platform',
  EXTERNAL = 'external',
}

export enum AccessMode {
  DAYS = 'days',
  LESSONS = 'lessons',
}

export enum OfferStatus {
  OFFERED = 'offered',
  ACCEPTED = 'accepted',
  CANCELED = 'canceled',
}

export enum PaymentStatus {
  AWAITING_PAYMENT = 'awaiting_payment',
  PAID = 'paid',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  CANCELED = 'canceled',
}

export enum PayoutStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  PAID = 'paid',
  FAILED = 'failed',
  HELD = 'held',
}

@Entity('teacher_plans')
export class TeacherPlan {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  code!: 'STANDARD' | 'PRO';

  @Column()
  title!: string;

  @Column({ default: 0 })
  priceMinor!: number;

  @Column({ default: 20 })
  includedStudents!: number;

  @Column({ default: 600 })
  includedLessonMinutes!: number;

  @Column({ default: true })
  isActive!: boolean;
}

@Entity('teacher_subscriptions')
export class TeacherSubscription {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @OneToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @OneToOne('TeacherPlan')
  @JoinColumn()
  plan!: TeacherPlan;

  @Column()
  status!: string;

  @Column({ type: 'timestamp' })
  currentPeriodStart!: Date;

  @Column({ type: 'timestamp' })
  currentPeriodEnd!: Date;
}

@Entity('plan_offers')
export class PlanOffer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @Column({ type: 'enum', enum: SettlementType, default: SettlementType.PLATFORM })
  settlementType!: SettlementType;

  @Column({ type: 'enum', enum: AccessMode, default: AccessMode.LESSONS })
  mode!: AccessMode;

  @Column({ default: 20 })
  amount!: number;

  @Column({ default: 30 })
  durationMin!: number;

  @Column({ nullable: true })
  priceMinor?: number;

  @Column({ nullable: true })
  gatewayFeeMinor?: number;

  @Column({ type: 'enum', enum: OfferStatus, default: OfferStatus.OFFERED })
  status!: OfferStatus;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @OneToOne('PlanOffer', { nullable: true })
  @JoinColumn()
  offer?: PlanOffer;

  @Column()
  amountMinor!: number;

  @Column({ default: 0 })
  gatewayFeeMinor!: number;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.AWAITING_PAYMENT })
  status!: PaymentStatus;

  @Column({ nullable: true })
  providerPaymentId?: string;

  @Column({ type: 'timestamp', nullable: true })
  paidAt?: Date;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('payouts')
export class Payout {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @ManyToOne('Payment', { nullable: true })
  @JoinColumn()
  payment?: Payment;

  @Column()
  amountMinor!: number;

  @Column({ type: 'enum', enum: PayoutStatus, default: PayoutStatus.PENDING })
  status!: PayoutStatus;

  @Column({ type: 'timestamp', nullable: true })
  paidAt?: Date;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('access_agreements')
export class AccessAgreement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @ManyToOne('PlanOffer')
  @JoinColumn()
  offer!: PlanOffer;

  @Column({ type: 'enum', enum: SettlementType })
  settlementType!: SettlementType;

  @Column({ type: 'jsonb', default: {} })
  terms!: Record<string, unknown>;

  @Column({ type: 'timestamp', nullable: true })
  confirmedAt?: Date;

  @Column({ default: 'active' })
  status!: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('external_access_notes')
export class ExternalAccessNote {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @Column({ nullable: true })
  amountMinor?: number;

  @Column({ type: 'text', nullable: true })
  note?: string;

  @ManyToOne('User', { nullable: true })
  @JoinColumn()
  createdBy?: User;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}
