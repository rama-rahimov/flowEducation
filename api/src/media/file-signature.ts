import { MediaType } from '../database/entities/media.entity.js';

export interface DetectedFile {
  mime: string;
  ext: string;
  type: MediaType;
}

function ascii(buffer: Buffer, start: number, end: number) {
  return buffer.subarray(start, end).toString('latin1');
}

/**
 * Detects the real format from the first bytes of the file ("magic numbers").
 * The browser-provided MIME type and file name are never trusted.
 * Only formats browsers can display are accepted; SVG is rejected on purpose
 * because it can carry scripts.
 */
export function detectFile(head: Buffer): DetectedFile | null {
  if (head.length < 12) return null;

  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg', type: MediaType.IMAGE };
  }
  if (head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', ext: 'png', type: MediaType.IMAGE };
  }
  if (ascii(head, 0, 6) === 'GIF87a' || ascii(head, 0, 6) === 'GIF89a') {
    return { mime: 'image/gif', ext: 'gif', type: MediaType.IMAGE };
  }
  if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp', type: MediaType.IMAGE };
  }
  if (ascii(head, 4, 8) === 'ftyp') {
    const brand = ascii(head, 8, 12);
    if (brand === 'avif' || brand === 'avis') return { mime: 'image/avif', ext: 'avif', type: MediaType.IMAGE };
    if (brand === 'qt  ') return { mime: 'video/quicktime', ext: 'mov', type: MediaType.VIDEO };
    if (brand === 'M4V ' || brand === 'M4VH' || brand === 'M4VP') return { mime: 'video/mp4', ext: 'm4v', type: MediaType.VIDEO };
    if (/^(isom|iso[2-9]|mp4[12]|avc1|dash|mmp4|MSNV|NDAS|f4v )$/.test(brand)) {
      return { mime: 'video/mp4', ext: 'mp4', type: MediaType.VIDEO };
    }
    return null;
  }
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
    // Matroska container: only the WebM flavour plays in browsers.
    if (head.includes(Buffer.from('webm'))) return { mime: 'video/webm', ext: 'webm', type: MediaType.VIDEO };
    return null;
  }
  if (ascii(head, 0, 4) === 'OggS') {
    return { mime: 'video/ogg', ext: 'ogv', type: MediaType.VIDEO };
  }
  return null;
}

export const ACCEPTED = {
  image: {
    mimes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'],
    extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'],
  },
  video: {
    mimes: ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'video/x-m4v'],
    extensions: ['mp4', 'm4v', 'webm', 'mov', 'ogv', 'ogg'],
  },
};
