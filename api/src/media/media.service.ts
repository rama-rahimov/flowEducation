import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Request, Response } from 'express';
import { In, IsNull, Repository } from 'typeorm';
import {
  MediaAsset,
  MediaSource,
  MediaType,
  MediaUsage,
} from '../database/entities/media.entity.js';
import { ACCEPTED, detectFile } from './file-signature.js';
import { ImageSearchService } from './image-search.service.js';
import { MediaConfig } from './media.config.js';
import { StorageService } from './storage.service.js';

export const UPLOAD_TMP_DIR = join(tmpdir(), 'flowedu-media-uploads');

export interface AssetMeta {
  source: MediaSource;
  title?: string;
  provider?: string | null;
  externalId?: string | null;
  sourceUrl?: string | null;
  author?: string | null;
  authorUrl?: string | null;
  license?: string | null;
  licenseUrl?: string | null;
  attribution?: string | null;
  prompt?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface ListQuery {
  type?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

const MATERIAL_ID_PATTERN = /^[A-Za-z0-9_.:-]{1,200}$/;

function clip(value: unknown, max: number) {
  const text = String(value ?? '').trim();
  return text ? text.slice(0, max) : null;
}

@Injectable()
export class MediaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaService.name);
  private cleanupTimer?: NodeJS.Timeout;
  /** Restores in progress, by storage key, so parallel requests download once. */
  private readonly restoring = new Map<string, Promise<boolean>>();

  constructor(
    @InjectRepository(MediaAsset) private readonly assets: Repository<MediaAsset>,
    @InjectRepository(MediaUsage) private readonly usages: Repository<MediaUsage>,
    private readonly storage: StorageService,
    private readonly config: MediaConfig,
    private readonly search: ImageSearchService,
  ) {}

  onModuleInit() {
    void fs.mkdir(UPLOAD_TMP_DIR, { recursive: true });
    // Remove files nobody uses any more, once an hour.
    this.cleanupTimer = setInterval(() => void this.cleanupOrphans(), 60 * 60 * 1000);
    this.cleanupTimer.unref?.();
    setTimeout(() => void this.cleanupOrphans(), 30_000).unref?.();
  }

  onModuleDestroy() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  // ---------------------------------------------------------------- config

  publicConfig(search: { providers: { id: string; label: string }[] }, aiEnabled: boolean) {
    return {
      image: {
        maxBytes: this.config.maxImageBytes,
        mimes: ACCEPTED.image.mimes,
        extensions: ACCEPTED.image.extensions,
      },
      video: {
        maxBytes: this.config.maxVideoBytes,
        mimes: ACCEPTED.video.mimes,
        extensions: ACCEPTED.video.extensions,
      },
      search,
      ai: { enabled: aiEnabled },
      storage: this.storage.driver,
    };
  }

  maxBytesFor(type: MediaType) {
    return type === MediaType.VIDEO ? this.config.maxVideoBytes : this.config.maxImageBytes;
  }

  // ---------------------------------------------------------------- DTOs

  toDto(asset: MediaAsset, usageCount = 0) {
    const available = !asset.deletedAt;
    const fileUrl = asset.storageKey && available ? `/api/media/${asset.id}/file` : null;
    return {
      id: asset.id,
      type: asset.type,
      source: asset.source,
      title: asset.title,
      mimeType: asset.mimeType ?? null,
      sizeBytes: asset.sizeBytes ?? null,
      width: asset.width ?? null,
      height: asset.height ?? null,
      url: fileUrl,
      thumbnailUrl: asset.youtubeId ? `https://i.ytimg.com/vi/${asset.youtubeId}/hqdefault.jpg` : asset.type === MediaType.IMAGE ? fileUrl : null,
      youtubeId: asset.youtubeId ?? null,
      embedUrl: asset.youtubeId ? `https://www.youtube-nocookie.com/embed/${asset.youtubeId}` : null,
      sourceUrl: asset.sourceUrl ?? null,
      provider: asset.provider ?? null,
      author: asset.author ?? null,
      authorUrl: asset.authorUrl ?? null,
      license: asset.license ?? null,
      licenseUrl: asset.licenseUrl ?? null,
      attribution: asset.attribution ?? null,
      prompt: asset.prompt ?? null,
      inLibrary: asset.inLibrary,
      usageCount,
      available,
      createdAt: asset.createdAt,
    };
  }

  private async usageCounts(ids: string[]) {
    if (!ids.length) return new Map<string, number>();
    const rows = await this.usages
      .createQueryBuilder('u')
      .select('u."assetId"', 'assetId')
      .addSelect('COUNT(*)::int', 'count')
      .where('u."assetId" IN (:...ids)', { ids })
      .groupBy('u."assetId"')
      .getRawMany<{ assetId: string; count: number }>();
    return new Map(rows.map((row) => [row.assetId, Number(row.count)]));
  }

  async dto(asset: MediaAsset) {
    const counts = await this.usageCounts([asset.id]);
    return this.toDto(asset, counts.get(asset.id) ?? 0);
  }

  // ---------------------------------------------------------------- library

  async list(ownerId: string, query: ListQuery) {
    const type = query.type === MediaType.VIDEO ? MediaType.VIDEO : MediaType.IMAGE;
    const pageSize = Math.min(Math.max(Number(query.pageSize) || 24, 1), 60);
    const page = Math.max(Number(query.page) || 1, 1);

    const builder = this.assets
      .createQueryBuilder('a')
      .where('a."ownerId" = :ownerId', { ownerId })
      .andWhere('a.type = :type', { type })
      .andWhere('a."inLibrary" = true')
      .andWhere('a."deletedAt" IS NULL');
    const term = String(query.q ?? '').trim();
    if (term) builder.andWhere('a.title ILIKE :term', { term: `%${term.replace(/[\\%_]/g, '\\$&')}%` });

    const [items, total] = await builder
      .orderBy('a."createdAt"', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    const counts = await this.usageCounts(items.map((item) => item.id));
    return {
      items: items.map((item) => this.toDto(item, counts.get(item.id) ?? 0)),
      total,
      page,
      pageSize,
    };
  }

  async getOwned(ownerId: string, id: string) {
    const asset = await this.assets.findOne({ where: { id } }).catch(() => null);
    if (!asset) throw new NotFoundException('Media not found');
    if (asset.ownerId !== ownerId) throw new ForbiddenException('This media belongs to another teacher');
    return asset;
  }

  async update(ownerId: string, id: string, patch: { title?: string; inLibrary?: boolean }) {
    const asset = await this.getOwned(ownerId, id);
    if (asset.deletedAt) throw new NotFoundException('This media file was removed');
    if (patch.title !== undefined) asset.title = clip(patch.title, 200) ?? asset.title;
    if (patch.inLibrary !== undefined) asset.inLibrary = patch.inLibrary;
    await this.assets.save(asset);
    await this.refreshOrphans([asset.id]);
    return this.dto(await this.getOwned(ownerId, id));
  }

  /**
   * Removes the asset from the Media Library. Materials that use it keep working:
   * the physical file stays while any material references it.
   */
  async removeFromLibrary(ownerId: string, id: string) {
    const asset = await this.getOwned(ownerId, id);
    asset.inLibrary = false;
    await this.assets.save(asset);
    await this.refreshOrphans([asset.id]);
    const usageCount = (await this.usageCounts([asset.id])).get(asset.id) ?? 0;
    return {
      id: asset.id,
      inLibrary: false,
      usageCount,
      keptForMaterials: usageCount > 0,
    };
  }

  // ---------------------------------------------------------------- usage

  /** Replaces the list of assets one material uses. Unknown or foreign ids are ignored. */
  async syncUsage(ownerId: string, materialId: string, mediaIds: string[]) {
    if (!MATERIAL_ID_PATTERN.test(materialId)) throw new BadRequestException('Invalid material id');
    const wanted = [...new Set(mediaIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 500);
    const owned = wanted.length
      ? await this.assets.find({ where: { id: In(wanted), ownerId }, select: { id: true } })
      : [];
    const ownedIds = new Set(owned.map((item) => item.id));

    const current = await this.usages.find({ where: { ownerId, materialId } });
    const currentIds = new Set(current.map((item) => item.assetId));
    const toRemove = current.filter((item) => !ownedIds.has(item.assetId));
    const toAdd = [...ownedIds].filter((id) => !currentIds.has(id));

    if (toRemove.length) await this.usages.delete({ id: In(toRemove.map((item) => item.id)) });
    if (toAdd.length) {
      await this.usages
        .createQueryBuilder()
        .insert()
        .values(toAdd.map((assetId) => ({ assetId, ownerId, materialId })))
        .orIgnore()
        .execute();
    }
    await this.refreshOrphans([...toAdd, ...toRemove.map((item) => item.assetId)]);
    return { materialId, mediaIds: [...ownedIds] };
  }

  /**
   * Usage for a material stored in the database. The material id is its real id,
   * so the record does not depend on the browser. Assets may belong to any of
   * `assetOwnerIds` (the material's owner, or the admin who made the catalog original).
   */
  async syncDbMaterialUsage(materialId: string, mediaIds: string[], assetOwnerIds: string[]) {
    const wanted = [...new Set(mediaIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 500);
    const owners = [...new Set(assetOwnerIds.filter(Boolean))];
    const found = wanted.length && owners.length
      ? await this.assets.find({ where: { id: In(wanted), ownerId: In(owners) }, select: { id: true, ownerId: true } })
      : [];
    const foundIds = new Map(found.map((item) => [item.id, item.ownerId]));

    const current = await this.usages.find({ where: { materialId } });
    const currentIds = new Set(current.map((item) => item.assetId));
    const toRemove = current.filter((item) => !foundIds.has(item.assetId));
    const toAdd = [...foundIds.keys()].filter((id) => !currentIds.has(id));

    if (toRemove.length) await this.usages.delete({ id: In(toRemove.map((item) => item.id)) });
    if (toAdd.length) {
      await this.usages
        .createQueryBuilder()
        .insert()
        .values(toAdd.map((assetId) => ({ assetId, ownerId: foundIds.get(assetId)!, materialId })))
        .orIgnore()
        .execute();
    }
    await this.refreshOrphans([...toAdd, ...toRemove.map((item) => item.assetId)]);
  }

  async releaseDbMaterial(materialId: string) {
    return this.syncDbMaterialUsage(materialId, [], []);
  }

  async releaseMaterial(ownerId: string, materialId: string) {
    return this.syncUsage(ownerId, materialId, []);
  }

  /** Marks assets that nobody needs any more, and un-marks the ones in use again. */
  private async refreshOrphans(ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    await this.assets.query(
      `UPDATE media_assets a SET "orphanedSince" = now()
       WHERE a.id = ANY($1::uuid[]) AND a."inLibrary" = false AND a."orphanedSince" IS NULL AND a."deletedAt" IS NULL
         AND NOT EXISTS (SELECT 1 FROM media_usages u WHERE u."assetId" = a.id)`,
      [unique],
    );
    await this.assets.query(
      `UPDATE media_assets a SET "orphanedSince" = NULL
       WHERE a.id = ANY($1::uuid[]) AND a."orphanedSince" IS NOT NULL
         AND (a."inLibrary" = true OR EXISTS (SELECT 1 FROM media_usages u WHERE u."assetId" = a.id))`,
      [unique],
    );
  }

  /**
   * Physically removes files that have been unused and outside the library for
   * longer than MEDIA_ORPHAN_GRACE_HOURS. Files referenced by any material are never removed.
   */
  async cleanupOrphans() {
    try {
      const cutoff = new Date(Date.now() - this.config.orphanGraceHours * 3600 * 1000);
      const candidates = await this.assets
        .createQueryBuilder('a')
        .where('a."orphanedSince" IS NOT NULL AND a."orphanedSince" < :cutoff', { cutoff })
        .andWhere('a."deletedAt" IS NULL AND a."inLibrary" = false')
        .andWhere('NOT EXISTS (SELECT 1 FROM media_usages u WHERE u."assetId" = a.id)')
        .take(100)
        .getMany();
      for (const asset of candidates) {
        if (asset.storageKey) {
          const sameFile = await this.assets
            .createQueryBuilder('a')
            .where('a."storageKey" = :key AND a.id <> :id AND a."deletedAt" IS NULL', { key: asset.storageKey, id: asset.id })
            .getCount();
          if (!sameFile) await this.storage.remove(asset.storageKey);
        }
        asset.deletedAt = new Date();
        await this.assets.save(asset);
      }
      if (candidates.length) this.logger.log(`Removed ${candidates.length} unused media file(s).`);
    } catch (error) {
      this.logger.warn(`Media cleanup skipped: ${(error as Error).message}`);
    }
  }

  // ---------------------------------------------------------------- files

  async serveFile(id: string, request: Request, response: Response) {
    const asset = await this.assets.findOne({ where: { id } }).catch(() => null);
    if (!asset || asset.deletedAt || !asset.storageKey) throw new NotFoundException('Media not found');
    if (!(await this.storage.exists(asset.storageKey))) await this.restoreFromSource(asset);
    await this.storage.serve(asset.storageKey, asset.mimeType ?? 'application/octet-stream', request, response);
  }

  /**
   * An image imported from image search whose file is gone (e.g. the server's temporary
   * disk was wiped) is downloaded again from the provider into the same storage key.
   * Uploaded and AI images cannot be restored. Returns whether the file is back.
   */
  private restoreFromSource(asset: MediaAsset): Promise<boolean> {
    const key = asset.storageKey;
    if (!key || asset.source !== MediaSource.SEARCH || !asset.provider || !asset.externalId) return Promise.resolve(false);
    let job = this.restoring.get(key);
    if (!job) {
      job = this.downloadAgain(asset, key)
        .catch((error) => {
          this.logger.warn(`Could not restore media ${asset.id}: ${(error as Error).message}`);
          return false;
        })
        .finally(() => this.restoring.delete(key));
      this.restoring.set(key, job);
    }
    return job;
  }

  private async downloadAgain(asset: MediaAsset, key: string) {
    const item = await this.search.resolveForImport(asset.provider!, asset.externalId!);
    let data: Buffer;
    try {
      data = await this.downloadImage(item.downloadUrl);
    } catch (error) {
      if (!item.fallbackUrl) throw error;
      data = await this.downloadImage(item.fallbackUrl);
    }
    const detected = detectFile(data.subarray(0, 64));
    if (!detected || detected.type !== MediaType.IMAGE) throw new Error('the provider returned no image');
    const path = join(UPLOAD_TMP_DIR, `${randomUUID()}.bin`);
    await fs.mkdir(UPLOAD_TMP_DIR, { recursive: true });
    try {
      await fs.writeFile(path, data);
      await this.storage.put(key, path, detected.mime, data.length);
    } finally {
      await fs.rm(path, { force: true }).catch(() => undefined);
    }
    this.logger.log(`Restored media ${asset.id} from ${asset.provider}.`);
    return true;
  }

  /**
   * Validates a file that is already on the API server's temp disk, stores it in
   * object storage and creates the asset row. The temp file is always removed.
   */
  async ingestFile(
    ownerId: string,
    tempPath: string,
    expectedType: MediaType | null,
    meta: AssetMeta,
    saveToLibrary: boolean,
  ) {
    try {
      const stat = await fs.stat(tempPath);
      if (!stat.size) throw new BadRequestException('The file is empty.');

      const handle = await fs.open(tempPath, 'r');
      const head = Buffer.alloc(64);
      await handle.read(head, 0, 64, 0);
      await handle.close();

      const detected = detectFile(head);
      if (!detected) {
        throw new UnsupportedMediaTypeException(
          expectedType === MediaType.VIDEO
            ? 'Unsupported video format. Use MP4, WebM, MOV or OGG.'
            : 'Unsupported image format. Use JPG, PNG, GIF, WebP or AVIF.',
        );
      }
      if (expectedType && detected.type !== expectedType) {
        throw new UnsupportedMediaTypeException(
          expectedType === MediaType.VIDEO ? 'This file is not a video.' : 'This file is not an image.',
        );
      }
      const maxBytes = this.maxBytesFor(detected.type);
      if (stat.size > maxBytes) {
        throw new PayloadTooLargeException(`The file is too large. Maximum: ${Math.round(maxBytes / 1024 / 1024)} MB.`);
      }

      const checksum = await sha256File(tempPath);
      const existing = await this.assets.findOne({
        where: { ownerId, checksum, type: detected.type, deletedAt: IsNull() },
        order: { createdAt: 'DESC' },
      });
      if (existing && !existing.deletedAt) {
        // Same file uploaded again: reuse the stored copy instead of duplicating it.
        if (saveToLibrary && !existing.inLibrary) {
          existing.inLibrary = true;
          if (meta.title) existing.title = clip(meta.title, 200) ?? existing.title;
          await this.assets.save(existing);
        }
        await this.refreshOrphans([existing.id]);
        return this.dto(existing);
      }

      const now = new Date();
      const key = `media/${ownerId}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${detected.ext}`;
      await this.storage.put(key, tempPath, detected.mime, stat.size);

      const asset = this.assets.create({
        ownerId,
        type: detected.type,
        source: meta.source,
        title: clip(meta.title, 200) ?? (detected.type === MediaType.VIDEO ? 'Video' : 'Image'),
        mimeType: detected.mime,
        sizeBytes: stat.size,
        width: meta.width ?? null,
        height: meta.height ?? null,
        storageKey: key,
        checksum,
        provider: clip(meta.provider, 40),
        externalId: clip(meta.externalId, 120),
        sourceUrl: clip(meta.sourceUrl, 2000),
        author: clip(meta.author, 200),
        authorUrl: clip(meta.authorUrl, 2000),
        license: clip(meta.license, 120),
        licenseUrl: clip(meta.licenseUrl, 2000),
        attribution: clip(meta.attribution, 2000),
        prompt: clip(meta.prompt, 4000),
        inLibrary: saveToLibrary,
        orphanedSince: saveToLibrary ? null : now,
      });
      const saved = await this.assets.save(asset);
      return this.toDto(saved, 0);
    } finally {
      await fs.rm(tempPath, { force: true }).catch(() => undefined);
    }
  }

  async ingestBuffer(ownerId: string, data: Buffer, expectedType: MediaType, meta: AssetMeta, saveToLibrary: boolean) {
    const path = join(UPLOAD_TMP_DIR, `${randomUUID()}.bin`);
    await fs.mkdir(UPLOAD_TMP_DIR, { recursive: true });
    await fs.writeFile(path, data);
    return this.ingestFile(ownerId, path, expectedType, meta, saveToLibrary);
  }

  /** Downloads a remote image (from an allowed provider) to a temp file with a size limit. */
  async downloadImage(url: string, headers: Record<string, string> = {}) {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new BadRequestException('Invalid image URL');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch(parsed, { headers: { 'User-Agent': 'FlowEducation/1.0 (media import)', ...headers }, signal: controller.signal, redirect: 'follow' });
      if (!response.ok || !response.body) throw new BadRequestException(`The image source refused the download (HTTP ${response.status}).`);
      const limit = this.config.maxImageBytes;
      const declared = Number(response.headers.get('content-length') ?? 0);
      if (declared > limit) throw new PayloadTooLargeException('The image is larger than the allowed size.');
      const chunks: Buffer[] = [];
      let total = 0;
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > limit) {
          controller.abort();
          throw new PayloadTooLargeException('The image is larger than the allowed size.');
        }
        chunks.push(Buffer.from(value));
      }
      return Buffer.concat(chunks);
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------------------------------------------------------------- YouTube

  async createYoutube(
    ownerId: string,
    info: { videoId: string; title: string; author?: string | null; authorUrl?: string | null },
    title: string | undefined,
    saveToLibrary: boolean,
  ) {
    const existing = await this.assets.findOne({ where: { ownerId, youtubeId: info.videoId, source: MediaSource.YOUTUBE } });
    if (existing) {
      if (existing.deletedAt) {
        existing.deletedAt = null;
      }
      if (saveToLibrary) existing.inLibrary = true;
      if (title) existing.title = clip(title, 200) ?? existing.title;
      await this.assets.save(existing);
      await this.refreshOrphans([existing.id]);
      return this.dto(existing);
    }
    const asset = this.assets.create({
      ownerId,
      type: MediaType.VIDEO,
      source: MediaSource.YOUTUBE,
      title: clip(title, 200) ?? clip(info.title, 200) ?? 'YouTube video',
      youtubeId: info.videoId,
      provider: 'youtube',
      externalId: info.videoId,
      sourceUrl: `https://www.youtube.com/watch?v=${info.videoId}`,
      author: clip(info.author, 200),
      authorUrl: clip(info.authorUrl, 2000),
      license: 'YouTube Terms of Service (embedded player)',
      inLibrary: saveToLibrary,
      orphanedSince: saveToLibrary ? null : new Date(),
    });
    return this.toDto(await this.assets.save(asset), 0);
  }
}

function sha256File(path: string) {
  return new Promise<string>((resolvePromise, reject) => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolvePromise(hash.digest('hex')))
      .on('error', reject);
  });
}
