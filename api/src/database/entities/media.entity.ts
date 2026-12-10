import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import type { User } from './user.entity.js';

export enum MediaType {
  IMAGE = 'image',
  VIDEO = 'video',
}

export enum MediaSource {
  UPLOAD = 'upload',
  SEARCH = 'search',
  AI = 'ai',
  YOUTUBE = 'youtube',
}

const bigintToNumber = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value === null || value === undefined ? null : Number(value)),
};

/**
 * One physical media resource (a file in object storage or a YouTube reference).
 * Binary data never lives in PostgreSQL: only the storage key and metadata.
 * `inLibrary` is the teacher's choice to keep it in the Media Library; usage in
 * materials is tracked separately in `media_usages`.
 */
@Entity('media_assets')
@Index(['ownerId', 'type', 'inLibrary'])
@Index(['ownerId', 'checksum'])
export class MediaAsset {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('User', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId' })
  owner?: User;

  @Column({ type: 'uuid' })
  ownerId!: string;

  @Column({ type: 'varchar', length: 10 })
  type!: MediaType;

  @Column({ type: 'varchar', length: 16 })
  source!: MediaSource;

  @Column({ type: 'varchar', length: 200, default: '' })
  title!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  mimeType?: string | null;

  @Column({ type: 'bigint', nullable: true, transformer: bigintToNumber })
  sizeBytes?: number | null;

  @Column({ type: 'int', nullable: true })
  width?: number | null;

  @Column({ type: 'int', nullable: true })
  height?: number | null;

  /** Key of the object in object storage (S3-compatible or local driver). */
  @Column({ type: 'varchar', length: 300, nullable: true })
  storageKey?: string | null;

  /** SHA-256 of the file, used to avoid storing the same upload twice. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  checksum?: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  youtubeId?: string | null;

  /** Original page of the resource (YouTube watch URL, Openverse/Pexels page). */
  @Column({ type: 'text', nullable: true })
  sourceUrl?: string | null;

  /** openverse | pexels | openai | youtube */
  @Column({ type: 'varchar', length: 40, nullable: true })
  provider?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  externalId?: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  author?: string | null;

  @Column({ type: 'text', nullable: true })
  authorUrl?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  license?: string | null;

  @Column({ type: 'text', nullable: true })
  licenseUrl?: string | null;

  @Column({ type: 'text', nullable: true })
  attribution?: string | null;

  /** Prompt used for AI-generated images. */
  @Column({ type: 'text', nullable: true })
  prompt?: string | null;

  @Column({ default: false })
  inLibrary!: boolean;

  /**
   * Set when the asset is neither in the library nor used by any material.
   * The physical file is removed only after a grace period from this moment.
   */
  @Column({ type: 'timestamptz', nullable: true })
  orphanedSince?: Date | null;

  /** Set once the physical file has been removed from storage. */
  @Column({ type: 'timestamptz', nullable: true })
  deletedAt?: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}

/**
 * A reference from a material to a media asset. Materials are identified by the
 * id the material builder gives them. One asset can be used by many materials
 * without duplicating the physical file.
 */
@Entity('media_usages')
@Unique(['assetId', 'materialId'])
@Index(['ownerId', 'materialId'])
export class MediaUsage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne('MediaAsset', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assetId' })
  asset?: MediaAsset;

  @Column({ type: 'uuid' })
  assetId!: string;

  @Column({ type: 'uuid' })
  ownerId!: string;

  @Column({ type: 'varchar', length: 200 })
  materialId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
