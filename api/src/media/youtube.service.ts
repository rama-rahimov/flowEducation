import { BadGatewayException, BadRequestException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtube-nocookie.com', 'youtube-nocookie.com']);

/** Extracts the 11-character video id from any common YouTube link format. */
export function parseYoutubeId(input: string): string | null {
  const raw = String(input ?? '').trim();
  if (ID.test(raw)) return raw;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;
  if (url.hostname.toLowerCase() === 'youtu.be') {
    const id = url.pathname.split('/')[1] ?? '';
    return ID.test(id) ? id : null;
  }
  const v = url.searchParams.get('v');
  if (v && ID.test(v)) return v;
  const match = /^\/(?:embed|shorts|live|v|e)\/([A-Za-z0-9_-]{11})/.exec(url.pathname);
  return match ? match[1] : null;
}

/**
 * Checks a YouTube link with the public oEmbed endpoint (no API key): it fails
 * for private, deleted and non-embeddable videos. The video itself is never downloaded.
 */
@Injectable()
export class YoutubeService {
  async resolve(input: string) {
    const videoId = parseYoutubeId(input);
    if (!videoId) throw new BadRequestException('This is not a valid YouTube link.');
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let response: globalThis.Response;
    try {
      response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`, { signal: controller.signal });
    } catch {
      throw new BadGatewayException('YouTube could not be reached to check this video. Try again.');
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 401 || response.status === 403) {
      throw new UnprocessableEntityException('The owner of this video does not allow playing it on other websites.');
    }
    if (response.status === 404 || response.status === 400) {
      throw new NotFoundException('This video does not exist, is private or was removed.');
    }
    if (!response.ok) throw new BadGatewayException('YouTube could not check this video. Try again.');
    const data = (await response.json().catch(() => ({}))) as any;
    return {
      videoId,
      title: String(data.title ?? 'YouTube video'),
      author: data.author_name ? String(data.author_name) : null,
      authorUrl: data.author_url ? String(data.author_url) : null,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
      watchUrl,
    };
  }
}
