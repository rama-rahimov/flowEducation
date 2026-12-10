import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type { Group } from './access.entity.js';
import type { LessonOccurrence } from './lesson.entity.js';
import type { StudentProfile, TeacherProfile } from './profile.entity.js';
import type { User } from './user.entity.js';

export enum ConversationType {
  DIRECT = 'direct',
  GROUP = 'group',
  LESSON = 'lesson',
}

@Entity('conversations')
@Index('UQ_direct_conversation', ['teacher', 'student'], {
  unique: true,
  where: `type = 'direct'`,
})
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'enum', enum: ConversationType })
  type!: ConversationType;

  @ManyToOne('TeacherProfile', { nullable: true })
  @JoinColumn()
  teacher?: TeacherProfile;

  @ManyToOne('User', { nullable: true })
  @JoinColumn()
  admin?: User;

  @ManyToOne('StudentProfile', { nullable: true })
  @JoinColumn()
  student?: StudentProfile;

  @ManyToOne('Group', { nullable: true })
  @JoinColumn()
  group?: Group;

  @ManyToOne('LessonOccurrence', { nullable: true })
  @JoinColumn()
  occurrence?: LessonOccurrence;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Conversation')
  @JoinColumn()
  conversation!: Conversation;

  @ManyToOne('User')
  @JoinColumn()
  sender!: User;

  @Column({ type: 'text' })
  body!: string;

  @Column({ type: 'jsonb', nullable: true })
  attachments?: unknown[] | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  /** The message this one answers ("Reply"). Kept as a quote even if it is edited. */
  @ManyToOne('Message', { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn()
  replyTo?: Message | null;

  /** Set when the sender edited the text (allowed for 5 minutes after sending). */
  @Column({ type: 'timestamp', nullable: true })
  editedAt?: Date | null;

  /**
   * "Delete for everyone": the row stays as a tombstone so every participant
   * sees "Message deleted", but its text and files are wiped.
   */
  @Column({ type: 'timestamp', nullable: true })
  deletedAt?: Date | null;

  @ManyToOne('User', { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn()
  deletedBy?: User | null;
}

/**
 * One row per (message, reader): written when the reader actually had the
 * message on screen in an open chat, not when it was merely delivered.
 */
@Entity('message_reads')
@Unique('UQ_message_reads_message_user', ['message', 'user'])
@Index('IDX_message_reads_user', ['user'])
export class MessageRead {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Message', { onDelete: 'CASCADE' })
  @JoinColumn()
  message!: Message;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn()
  user!: User;

  @Column({ type: 'timestamp', default: () => 'now()' })
  readAt!: Date;
}

/** "Delete for me": hides one message for one user only. */
@Entity('message_hidden')
@Unique('UQ_message_hidden_message_user', ['message', 'user'])
export class MessageHidden {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Message', { onDelete: 'CASCADE' })
  @JoinColumn()
  message!: Message;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn()
  user!: User;

  @Column({ type: 'timestamp', default: () => 'now()' })
  hiddenAt!: Date;
}

/**
 * "Clear chat": for this user, every message created up to clearedAt is
 * hidden. Other participants keep their full history.
 */
@Entity('conversation_clears')
@Unique('UQ_conversation_clears_conversation_user', ['conversation', 'user'])
export class ConversationClear {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('Conversation', { onDelete: 'CASCADE' })
  @JoinColumn()
  conversation!: Conversation;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn()
  user!: User;

  @Column({ type: 'timestamp', default: () => 'now()' })
  clearedAt!: Date;
}
