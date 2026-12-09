import { BadRequestException } from '@nestjs/common';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const MAX_INLINE_COVER = 3 * 1024 * 1024;

/** Trims the title and rejects empty ones. */
export function requireTitle(raw: string | undefined, emptyMessage: string) {
  const title = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!title) throw new BadRequestException(emptyMessage);
  if (title.length > 200) throw new BadRequestException('The name is too long (200 characters at most).');
  return title;
}

/**
 * Covers are files from the media service, bundled pictures in /public, https links,
 * or (only for older browser data) inline image data URLs.
 */
export function cleanCoverUrl(raw: string | undefined | null) {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (/^\/api\/media\/[0-9a-f-]{36}\/file$/i.test(value)) return value;
  if (/^\/[A-Za-z0-9/_.-]+\.(svg|png|jpe?g|webp|gif|avif)$/i.test(value)) return value;
  if (/^https:\/\/[^\s]+$/i.test(value) && value.length <= 2000) return value;
  if (/^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    if (value.length > MAX_INLINE_COVER) throw new BadRequestException('The cover image is too large.');
    return value;
  }
  throw new BadRequestException('Unsupported cover image.');
}

/** Media ids referenced anywhere in a material: section/exercise media and the cover. */
export function collectMediaIds(content: unknown, coverUrl?: string | null) {
  const ids = new Set<string>();
  const visit = (value: unknown, depth: number) => {
    if (depth > 12 || !value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, depth + 1));
      return;
    }
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'mediaId' && typeof item === 'string' && UUID.test(item)) ids.add(item.toLowerCase());
      else if (item && typeof item === 'object') visit(item, depth + 1);
    }
  };
  visit(content, 0);
  const cover = coverUrl?.match(/^\/api\/media\/([0-9a-f-]{36})\/file$/i);
  if (cover) ids.add(cover[1].toLowerCase());
  return [...ids];
}

export function isUniqueViolation(error: unknown, constraint?: string) {
  const driverError = (error as { driverError?: { code?: string; constraint?: string } })?.driverError
    ?? (error as { code?: string; constraint?: string });
  if (driverError?.code !== '23505') return false;
  return !constraint || driverError.constraint === constraint;
}
