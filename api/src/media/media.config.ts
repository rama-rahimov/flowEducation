import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';

function num(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function flag(value: unknown) {
  return ['1', 'true', 'yes', 'on'].includes(String(value ?? '').toLowerCase());
}

/** All media settings, read from the environment (.env) with safe defaults. */
@Injectable()
export class MediaConfig {
  constructor(private readonly config: ConfigService) {}

  private get(name: string) {
    const value = this.config.get(name);
    return value === undefined || value === null ? undefined : String(value).trim();
  }

  get maxImageBytes() {
    return num(this.get('MEDIA_MAX_IMAGE_MB'), 10) * 1024 * 1024;
  }

  get maxVideoBytes() {
    return num(this.get('MEDIA_MAX_VIDEO_MB'), 500) * 1024 * 1024;
  }

  /** Hours an unused, non-library file is kept before it is physically removed. */
  get orphanGraceHours() {
    return num(this.get('MEDIA_ORPHAN_GRACE_HOURS'), 168);
  }

  get storageDriver(): 'local' | 's3' {
    const driver = (this.get('STORAGE_DRIVER') ?? '').toLowerCase();
    if (driver === 's3' || driver === 'local') return driver;
    return this.get('S3_BUCKET') ? 's3' : 'local';
  }

  get localDir() {
    return resolve(this.get('MEDIA_LOCAL_DIR') || resolve(process.cwd(), 'storage', 'media'));
  }

  get s3() {
    const region = this.get('S3_REGION') || 'us-east-1';
    return {
      bucket: this.get('S3_BUCKET') ?? '',
      region,
      endpoint: (this.get('S3_ENDPOINT') || `https://s3.${region}.amazonaws.com`).replace(/\/+$/, ''),
      accessKeyId: this.get('S3_ACCESS_KEY_ID') ?? '',
      secretAccessKey: this.get('S3_SECRET_ACCESS_KEY') ?? '',
      forcePathStyle: flag(this.get('S3_FORCE_PATH_STYLE')),
      publicBaseUrl: (this.get('S3_PUBLIC_BASE_URL') ?? '').replace(/\/+$/, ''),
      urlTtlSeconds: num(this.get('S3_URL_TTL_SECONDS'), 3600),
    };
  }

  get pexelsApiKey() {
    return this.get('PEXELS_API_KEY') ?? '';
  }

  get openverseEnabled() {
    return (this.get('OPENVERSE_ENABLED') ?? 'true').toLowerCase() !== 'false';
  }

  get openaiApiKey() {
    return this.get('OPENAI_API_KEY') ?? '';
  }

  /**
   * OpenAI retired gpt-image-1 on 2026-10-23 (and gpt-image-1.5 / -mini on
   * 2026-12-01), so the default is its recommended successor. Override with
   * OPENAI_IMAGE_MODEL when OpenAI publishes a newer one.
   */
  get openaiImageModel() {
    return this.get('OPENAI_IMAGE_MODEL') || 'gpt-image-2.5-sunburst';
  }

  get openaiBaseUrl() {
    return (this.get('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/+$/, '');
  }

  get aiHourlyLimit() {
    return num(this.get('AI_IMAGE_HOURLY_LIMIT'), 20);
  }
}
