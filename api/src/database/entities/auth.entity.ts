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
import type { User } from './user.entity.js';

/**
 * One-time link that lets an invited student choose a password.
 * Only the SHA-256 of the token is stored; a new link revokes the older ones.
 * Constraint names are fixed so the migration and the entity match exactly.
 */
@Entity('activation_tokens')
@Unique('UQ_activation_tokens_tokenHash', ['tokenHash'])
@Index('IDX_activation_tokens_userId', ['user'])
export class ActivationToken {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_activation_tokens' })
  id!: string;

  @Column({ type: 'varchar', length: 64 })
  tokenHash!: string;

  @ManyToOne('User', { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_activation_tokens_user' })
  user!: User;

  @Column({ type: 'timestamp' })
  expiresAt!: Date;

  /** Set when the student activated the account with this token. */
  @Column({ type: 'timestamp', nullable: true })
  usedAt?: Date | null;

  /** Set when a newer link replaced this one. */
  @Column({ type: 'timestamp', nullable: true })
  revokedAt?: Date | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

/**
 * A signed-in device (one refresh-token family). The refresh token the browser
 * holds is "<session id>.<secret>"; only the SHA-256 of the current secret (and
 * of the one before it, for a short grace window) is stored. Presenting any
 * older secret means the token was stolen or replayed, so the session is revoked.
 */
@Entity('user_sessions')
@Index('IDX_user_sessions_userId', ['user'])
export class UserSession {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_user_sessions' })
  id!: string;

  @ManyToOne('User', { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_user_sessions_user' })
  user!: User;

  @Column({ type: 'varchar', length: 64 })
  tokenHash!: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  previousTokenHash?: string | null;

  @Column({ type: 'timestamp', nullable: true })
  rotatedAt?: Date | null;

  @Column({ type: 'timestamp' })
  expiresAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  revokedAt?: Date | null;

  /** logout | logout_all | password_changed | blocked | reuse_detected | expired */
  @Column({ type: 'varchar', length: 32, nullable: true })
  revokedReason?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent?: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip?: string | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @Column({ type: 'timestamp', default: () => 'now()' })
  lastUsedAt!: Date;
}
