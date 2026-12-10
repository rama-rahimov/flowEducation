import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { LessonOccurrence } from './lesson.entity.js';
import type { StudentProfile, TeacherProfile } from './profile.entity.js';
import type { User } from './user.entity.js';

export enum MaterialKind {
  FILE = 'file',
  LINK = 'link',
  TEXT = 'text',
  EMBED = 'embed',
  LESSON = 'lesson',
}

/** personal: a teacher's own material. catalog: created by an admin for the shared catalog. */
export enum MaterialScope {
  PERSONAL = 'personal',
  CATALOG = 'catalog',
}

export enum MaterialStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
}

/** Lower-cased, trimmed, single-spaced title used for uniqueness checks. */
export function titleKeyOf(title: string) {
  return title.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export enum WordStatus {
  NEW = 'new',
  LEARNING = 'learning',
  KNOWN = 'known',
}

@Entity('materials')
// One teacher cannot have two personal materials with the same name; other teachers can.
@Index('UQ_materials_personal_owner_title', ['ownerId', 'titleKey'], {
  unique: true,
  where: `"scope" = 'personal'`,
})
// Published catalog materials have globally unique names.
@Index('UQ_materials_catalog_published_title', ['publishedTitleKey'], {
  unique: true,
  where: `"scope" = 'catalog' AND "status" = 'published'`,
})
// Materials imported from a browser's local storage are imported once per owner.
@Index('UQ_materials_owner_legacy', ['ownerId', 'legacyId'], {
  unique: true,
  where: `"legacyId" IS NOT NULL`,
})
@Index('IDX_materials_scope_status', ['scope', 'status'])
export class Material {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Kept for older rows; new materials are linked to their owner (a user) instead. */
  @ManyToOne('TeacherProfile', { nullable: true })
  @JoinColumn()
  teacher?: TeacherProfile | null;

  @ManyToOne('User', { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId' })
  owner?: User | null;

  @Column({ type: 'uuid', nullable: true })
  ownerId?: string | null;

  @Column({ type: 'enum', enum: MaterialKind })
  kind!: MaterialKind;

  @Column({ type: 'varchar', length: 16, default: MaterialScope.PERSONAL })
  scope!: MaterialScope;

  @Column({ type: 'varchar', length: 16, default: MaterialStatus.DRAFT })
  status!: MaterialStatus;

  @Column()
  title!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  titleKey!: string;

  /** Title key of the published catalog version; unique among published catalog materials. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  publishedTitleKey?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'text', nullable: true })
  body?: string;

  @Column({ nullable: true })
  url?: string;

  @Column({ nullable: true })
  storageKey?: string;

  @Column({ type: 'text', nullable: true })
  coverUrl?: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  level?: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  price?: string | null;

  /** Lesson content: { sections: [...] }, or { fileName } for uploaded files. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  content!: Record<string, unknown>;

  /** Catalog only: the version teachers see, frozen at publish time. */
  @Column({ type: 'jsonb', nullable: true })
  publishedContent?: Record<string, unknown> | null;

  @Column({ default: false })
  unpublishedChanges!: boolean;

  /** For a teacher's copy of a catalog material: the catalog material it came from. */
  @Column({ type: 'uuid', nullable: true })
  sourceId?: string | null;

  /** The id the material had in browser storage before materials moved to the database. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  legacyId?: string | null;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt?: Date | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}

@Entity('words')
export class Word {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  text!: string;

  @Column()
  translation!: string;

  @Column({ nullable: true })
  example?: string;

  @Column({ default: 'en' })
  language!: string;
}

@Entity('word_captures')
export class WordCapture {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @ManyToOne('Word')
  @JoinColumn()
  word!: Word;

  @ManyToOne('Material', { nullable: true })
  @JoinColumn()
  material?: Material;

  @ManyToOne('LessonOccurrence', { nullable: true })
  @JoinColumn()
  occurrence?: LessonOccurrence;

  @Column({ type: 'text', nullable: true })
  context?: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('word_progress')
export class WordProgress {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('StudentProfile')
  @JoinColumn()
  student!: StudentProfile;

  @ManyToOne('Word')
  @JoinColumn()
  word!: Word;

  @Column({ type: 'enum', enum: WordStatus, default: WordStatus.NEW })
  status!: WordStatus;

  @Column({ default: 0 })
  correctCount!: number;

  @Column({ default: 0 })
  wrongCount!: number;

  @Column({ type: 'timestamp', nullable: true })
  nextReviewAt?: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}

@Entity('catalog_items')
export class CatalogItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  title!: string;

  @Column({ default: 'other' })
  kind!: 'word_set' | 'pdf' | 'board_template' | 'other';

  @Column({ default: true })
  isFree!: boolean;

  @Column({ default: 0 })
  priceMinor!: number;

  @ManyToOne('User', { nullable: true })
  @JoinColumn()
  createdBy?: User;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('teacher_purchases')
export class TeacherPurchase {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('TeacherProfile')
  @JoinColumn()
  teacher!: TeacherProfile;

  @ManyToOne('CatalogItem')
  @JoinColumn()
  item!: CatalogItem;

  @Column({ default: 'paid' })
  status!: 'paid' | 'refunded';

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;
}

@Entity('whiteboards')
@Index('UQ_whiteboards_owner_title', ['ownerId', 'titleKey'], { unique: true })
@Index('UQ_whiteboards_owner_legacy', ['ownerId', 'legacyId'], {
  unique: true,
  where: `"legacyId" IS NOT NULL`,
})
export class Whiteboard {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Kept for older rows; boards are linked to their owner (a user). */
  @ManyToOne('TeacherProfile', { nullable: true })
  @JoinColumn()
  teacher?: TeacherProfile | null;

  @ManyToOne('User', { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId' })
  owner?: User | null;

  @Column({ type: 'uuid', nullable: true })
  ownerId?: string | null;

  @Column()
  title!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  titleKey!: string;

  @Column({ type: 'text', nullable: true })
  coverUrl?: string | null;

  /** Board content: { elements: [...] }. */
  @Column({ type: 'jsonb', default: {} })
  data!: Record<string, unknown>;

  @Column({ type: 'varchar', length: 200, nullable: true })
  legacyId?: string | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}
