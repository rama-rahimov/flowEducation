import {
  Column,
  CreateDateColumn,
  Entity,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { StudentProfile } from './profile.entity.js';
import type { TeacherProfile } from './profile.entity.js';

/**
 * Roles are stored as numbers in PostgreSQL.
 * 1 - student, 2 - teacher, 3 - admin.
 * Admin accounts are created directly in the database, not through registration.
 */
export interface UserPreferences {
  language?: string;
  notifications?: { browser?: boolean; sound?: boolean };
}

export enum UserRole {
  STUDENT = 1,
  TEACHER = 2,
  ADMIN = 3,
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  passwordHash!: string;

  @Column({ type: 'int', default: UserRole.STUDENT })
  role!: UserRole;

  @Column({ nullable: true })
  displayName?: string;

  @Column({ nullable: true })
  firstName?: string;

  @Column({ nullable: true })
  lastName?: string;

  @Column({ type: 'date', nullable: true })
  birthDate?: string;

  @Column({ nullable: true })
  gender?: string;

  @Column({ nullable: true })
  location?: string;

  @Column({ nullable: true, length: 120 })
  phone?: string;

  @Column({ nullable: true, length: 120 })
  country?: string;

  @Column({ nullable: true, length: 120 })
  timezone?: string;

  /** Profile photo: a small data URL or an https URL. */
  @Column({ type: 'text', nullable: true })
  avatarUrl?: string | null;

  /** { language, notifications: { browser, sound } } */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  preferences!: UserPreferences;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @OneToOne('TeacherProfile', (profile: TeacherProfile) => profile.user, {
    nullable: true,
  })
  teacherProfile?: TeacherProfile;

  @OneToOne('StudentProfile', (profile: StudentProfile) => profile.user, {
    nullable: true,
  })
  studentProfile?: StudentProfile;
}
