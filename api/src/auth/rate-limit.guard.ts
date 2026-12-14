import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

export interface RateLimitOptions {
  /** Bucket name, e.g. "activation-resend". */
  key: string;
  /** Requests allowed from one client address in the window. */
  perClient: number;
  /** Requests allowed from everybody together in the window (mass abuse cap). */
  total?: number;
  windowMs: number;
}

const RATE_LIMIT = 'flowedu:rate-limit';

/** Limits a public endpoint by client address, plus an optional global cap. */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT, options);

/**
 * In-memory fixed-window limiter. The API runs as one process behind Next.js,
 * so memory is enough; after a restart the counters simply start again.
 * Per-email limits for emails live in the database (see ActivationService).
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.get<RateLimitOptions>(RATE_LIMIT, context.getHandler());
    if (!options) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    this.sweep(now);

    const client = clientAddress(request);
    const checks: Array<[string, number]> = [[`${options.key}:ip:${client}`, options.perClient]];
    if (options.total) checks.push([`${options.key}:all`, options.total]);

    for (const [bucket, limit] of checks) {
      const entry = this.hits.get(bucket);
      if (entry && entry.resetAt > now && entry.count >= limit) {
        const seconds = Math.ceil((entry.resetAt - now) / 1000);
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            code: 'RATE_LIMITED',
            retryAfter: seconds,
            message: `Too many requests. Try again in ${formatWait(seconds)}.`,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    for (const [bucket] of checks) {
      const entry = this.hits.get(bucket);
      if (entry && entry.resetAt > now) entry.count += 1;
      else this.hits.set(bucket, { count: 1, resetAt: now + options.windowMs });
    }
    return true;
  }

  private sweep(now: number) {
    if (this.hits.size < 5000) return;
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
  }
}

/**
 * The browser reaches the API only through the Next.js server, which forwards
 * the original X-Forwarded-For. The API port is not public, so the header is
 * set by our own proxy chain.
 */
export function clientAddress(request: Request): string {
  const forwarded = request.headers['x-forwarded-for'];
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const first = value?.split(',')[0]?.trim();
  return (first || request.ip || request.socket?.remoteAddress || 'unknown').slice(0, 64);
}

export function formatWait(seconds: number) {
  if (seconds < 90) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}
