import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Group } from './access.entity.js';
import type { User } from './user.entity.js';

export enum CallSessionStatus {
  CALLING = 'calling',
  ACTIVE = 'active',
  ENDED = 'ended',
}

@Entity('call_sessions')
export class CallSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Group')
  @JoinColumn()
  group!: Group;

  @ManyToOne('User')
  @JoinColumn()
  initiatedBy!: User;

  @Column({
    type: 'enum',
    enum: CallSessionStatus,
    default: CallSessionStatus.CALLING,
  })
  status!: CallSessionStatus;

  @Column({ default: false })
  livekitEnabled!: boolean;

  @Column({ nullable: true })
  roomName?: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}
