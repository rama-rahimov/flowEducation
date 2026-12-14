import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, createHmac } from 'node:crypto';
import { createReadStream, openAsBlob, promises as fs } from 'node:fs';
import * as http from 'node:http';
import * as https from 'node:https';
import { dirname, join, normalize, sep } from 'node:path';
import type { Request, Response } from 'express';
import { ACCEPTED } from './file-signature.js';
import { MediaConfig } from './media.config.js';

/**
 * Object storage for media files.
 *  - "s3": any S3-compatible storage (AWS S3, Cloudflare R2, Yandex Object Storage,
 *    MinIO...). Requests are signed with AWS Signature V4, no SDK needed.
 *  - "cloudinary": a Cloudinary account (signed REST uploads, no SDK needed). Files are
 *    delivered from Cloudinary's public CDN URLs.
 *  - "local": a folder on the API server, for local development only.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(private readonly config: MediaConfig) {
    if (config.storageDriver === 'local' && process.env.NODE_ENV === 'production') {
      this.logger.warn('STORAGE_DRIVER=local in production: media files are kept on the API server disk. Configure S3_* or CLOUDINARY_URL for object storage.');
    }
    if (config.storageDriver === 'cloudinary') this.assertCloudinary();
  }

  get driver() {
    return this.config.storageDriver;
  }

  async put(key: string, filePath: string, contentType: string, size: number) {
    if (this.driver === 'local') {
      const target = this.localPath(key);
      await fs.mkdir(dirname(target), { recursive: true });
      await fs.copyFile(filePath, target);
      return;
    }
    if (this.driver === 'cloudinary') {
      const { publicId } = cloudinaryAsset(key);
      const form = this.cloudinaryForm({ public_id: publicId, overwrite: 'true' });
      form.append('file', await openAsBlob(filePath, { type: contentType }));
      await this.cloudinaryCall(key, 'upload', form);
      return;
    }
    const url = this.presign('PUT', key, 900);
    const status = await this.send('PUT', url, {
      'Content-Type': contentType,
      'Content-Length': String(size),
    }, filePath);
    if (status < 200 || status >= 300) {
      throw new ServiceUnavailableException(`Object storage rejected the upload (HTTP ${status}).`);
    }
  }

  /**
   * Whether the file is still there. Only the local driver can lose files (a temporary
   * server disk is wiped on redeploy/restart); S3 is assumed to keep them.
   */
  async exists(key: string) {
    if (this.driver !== 'local') return true;
    return Boolean(await fs.stat(this.localPath(key)).catch(() => null));
  }

  async remove(key: string) {
    if (this.driver === 'local') {
      await fs.rm(this.localPath(key), { force: true });
      return;
    }
    if (this.driver === 'cloudinary') {
      const { publicId } = cloudinaryAsset(key);
      await this.cloudinaryCall(key, 'destroy', this.cloudinaryForm({ public_id: publicId, invalidate: 'true' }));
      return;
    }
    const status = await this.send('DELETE', this.presign('DELETE', key, 300), {});
    if (status >= 300 && status !== 404) {
      throw new ServiceUnavailableException(`Object storage refused to delete the file (HTTP ${status}).`);
    }
  }

  /** Sends the file to the client: a redirect to a signed URL (S3) or a ranged stream (local). */
  async serve(key: string, contentType: string, request: Request, response: Response) {
    if (this.driver === 'cloudinary') {
      const { cloudName } = this.assertCloudinary();
      const { publicId, resourceType, ext } = cloudinaryAsset(key);
      response.setHeader('Cache-Control', 'private, max-age=86400');
      response.redirect(302, `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/${resourceType}/upload/${encodeKey(publicId)}${ext ? `.${ext}` : ''}`);
      return;
    }
    if (this.driver === 's3') {
      const { publicBaseUrl, urlTtlSeconds } = this.config.s3;
      const target = publicBaseUrl
        ? `${publicBaseUrl}/${encodeKey(key)}`
        : this.presign('GET', key, urlTtlSeconds);
      response.setHeader('Cache-Control', `private, max-age=${Math.max(60, Math.floor(urlTtlSeconds / 2))}`);
      response.redirect(302, target);
      return;
    }

    const path = this.localPath(key);
    const stat = await fs.stat(path).catch(() => null);
    if (!stat) throw new NotFoundException('File not found');

    response.setHeader('Content-Type', contentType);
    response.setHeader('Accept-Ranges', 'bytes');
    response.setHeader('Cache-Control', 'private, max-age=86400');
    response.setHeader('X-Content-Type-Options', 'nosniff');

    const range = /^bytes=(\d*)-(\d*)$/.exec(String(request.headers.range ?? ''));
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : stat.size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : stat.size - 1;
      start = Math.max(0, start);
      end = Math.min(end, stat.size - 1);
      if (start > end) {
        response.status(416).setHeader('Content-Range', `bytes */${stat.size}`);
        response.end();
        return;
      }
      response.status(206);
      response.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      response.setHeader('Content-Length', String(end - start + 1));
      createReadStream(path, { start, end }).pipe(response);
      return;
    }
    response.setHeader('Content-Length', String(stat.size));
    createReadStream(path).pipe(response);
  }

  private localPath(key: string) {
    const root = this.config.localDir;
    const target = normalize(join(root, ...key.split('/')));
    if (!target.startsWith(root + sep)) throw new NotFoundException('File not found');
    return target;
  }

  private assertCloudinary() {
    const account = this.config.cloudinary;
    if (!account.cloudName || !account.apiKey || !account.apiSecret) {
      throw new ServiceUnavailableException('Cloudinary is not configured (CLOUDINARY_URL).');
    }
    return account;
  }

  /** Form fields of a signed Cloudinary API call (signature = SHA-1 of sorted params + secret). */
  private cloudinaryForm(params: Record<string, string>) {
    const { apiKey, apiSecret } = this.assertCloudinary();
    const signed: Record<string, string> = { ...params, timestamp: String(Math.floor(Date.now() / 1000)) };
    const toSign = Object.keys(signed)
      .sort()
      .map((name) => `${name}=${signed[name]}`)
      .join('&');
    const form = new FormData();
    Object.entries(signed).forEach(([name, value]) => form.append(name, value));
    form.append('api_key', apiKey);
    form.append('signature', createHash('sha1').update(toSign + apiSecret).digest('hex'));
    return form;
  }

  private async cloudinaryCall(key: string, action: 'upload' | 'destroy', form: FormData) {
    const { cloudName } = this.assertCloudinary();
    const { resourceType } = cloudinaryAsset(key);
    let response: globalThis.Response;
    try {
      response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/${action}`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(10 * 60 * 1000),
      });
    } catch (error) {
      this.logger.error(`Cloudinary ${action} failed: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Cloudinary is not reachable.');
    }
    const body = (await response.json().catch(() => ({}))) as { error?: { message?: string }; result?: string };
    if (!response.ok) {
      const message = body.error?.message ?? `HTTP ${response.status}`;
      this.logger.error(`Cloudinary ${action} of ${key} rejected: ${message}`);
      throw new ServiceUnavailableException(`Cloudinary rejected the ${action === 'upload' ? 'upload' : 'deletion'}: ${message}`);
    }
    return body;
  }

  private assertS3() {
    const s3 = this.config.s3;
    if (!s3.bucket || !s3.accessKeyId || !s3.secretAccessKey) {
      throw new ServiceUnavailableException('Object storage is not configured (S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY).');
    }
    return s3;
  }

  /** Builds a pre-signed URL (AWS Signature Version 4, query string auth). */
  presign(method: string, key: string, expiresSeconds: number) {
    const s3 = this.assertS3();
    const endpoint = new URL(s3.endpoint);
    const host = s3.forcePathStyle ? endpoint.host : `${s3.bucket}.${endpoint.host}`;
    const basePath = endpoint.pathname.replace(/\/+$/, '');
    const path = `${basePath}/${s3.forcePathStyle ? `${encodeRfc3986(s3.bucket)}/` : ''}${encodeKey(key)}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const scope = `${dateStamp}/${s3.region}/s3/aws4_request`;

    const params: Record<string, string> = {
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${s3.accessKeyId}/${scope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(Math.min(604800, Math.max(1, Math.floor(expiresSeconds)))),
      'X-Amz-SignedHeaders': 'host',
    };
    const query = Object.keys(params)
      .sort()
      .map((name) => `${encodeRfc3986(name)}=${encodeRfc3986(params[name])}`)
      .join('&');

    const canonicalRequest = [method, path, query, `host:${host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      scope,
      createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const kDate = createHmac('sha256', `AWS4${s3.secretAccessKey}`).update(dateStamp).digest();
    const kRegion = createHmac('sha256', kDate).update(s3.region).digest();
    const kService = createHmac('sha256', kRegion).update('s3').digest();
    const kSigning = createHmac('sha256', kService).update('aws4_request').digest();
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    return `${endpoint.protocol}//${host}${path}?${query}&X-Amz-Signature=${signature}`;
  }

  private send(method: string, url: string, headers: Record<string, string>, bodyFile?: string) {
    return new Promise<number>((resolvePromise, reject) => {
      const target = new URL(url);
      const client = target.protocol === 'http:' ? http : https;
      const request = client.request(target, { method, headers }, (response) => {
        response.resume();
        response.on('end', () => resolvePromise(response.statusCode ?? 0));
      });
      request.setTimeout(10 * 60 * 1000, () => request.destroy(new Error('Object storage timeout')));
      request.on('error', (error) => {
        this.logger.error(`Object storage ${method} failed: ${error.message}`);
        reject(new ServiceUnavailableException('Object storage is not reachable.'));
      });
      if (bodyFile) {
        createReadStream(bodyFile).on('error', reject).pipe(request);
      } else {
        request.end();
      }
    });
  }
}

function encodeRfc3986(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodeKey(key: string) {
  return key.split('/').map(encodeRfc3986).join('/');
}

/** Cloudinary keeps the extension apart from the public id, and images apart from videos. */
function cloudinaryAsset(key: string) {
  const match = /^(.*)\.([A-Za-z0-9]+)$/.exec(key);
  const publicId = match ? match[1] : key;
  const ext = match ? match[2].toLowerCase() : '';
  const resourceType = ACCEPTED.video.extensions.includes(ext) ? 'video' : 'image';
  return { publicId, ext, resourceType };
}
