'use client';

import { apiRequest, patchJson, postJson } from '@/lib/client-api';
import { makeId } from '@/lib/lesson-content';

/*
 * Media helpers for the material builder.
 * A material keeps only small references to media (`section.media`, `exercise.media`);
 * the files themselves live in object storage behind /api/media.
 */

let configPromise = null;

export function getMediaConfig() {
  if (!configPromise) {
    configPromise = apiRequest('/api/media/config').catch((error) => {
      configPromise = null;
      throw error;
    });
  }
  return configPromise;
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024 * 1024) return `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (value >= 1024 * 1024) return `${Math.round(value / 1024 / 1024)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${value} B`;
}

/** Client-side check before uploading. The server checks the real file content again. */
export function validateFile(file, kind, config) {
  if (!file) return 'Choose a file.';
  const rules = config?.[kind];
  const extension = String(file.name ?? '').split('.').pop().toLowerCase();
  const typeOk = rules
    ? rules.mimes.includes(file.type) || rules.extensions.includes(extension)
    : String(file.type).startsWith(`${kind}/`);
  if (!typeOk) {
    return kind === 'video'
      ? 'Unsupported video format. Use MP4, WebM, MOV or OGG.'
      : 'Unsupported image format. Use JPG, PNG, GIF, WebP or AVIF.';
  }
  if (rules && file.size > rules.maxBytes) {
    return `The file is ${formatBytes(file.size)}. The maximum is ${formatBytes(rules.maxBytes)}.`;
  }
  if (!file.size) return 'The file is empty.';
  return '';
}

/** Uploads with real progress events. Returns { promise, abort }. */
export function uploadMedia(file, kind, { title, saveToLibrary }, onProgress) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise((resolve, reject) => {
    const form = new FormData();
    if (title) form.append('title', title);
    form.append('saveToLibrary', saveToLibrary ? 'true' : 'false');
    form.append('file', file);

    xhr.open('POST', `/api/media/upload?type=${kind}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.message ?? (xhr.status === 413 ? 'The file is too large.' : 'Upload failed. Try again.')));
    };
    xhr.onerror = () => reject(new Error('Network error. Check your connection and try again.'));
    xhr.onabort = () => reject(new Error('Upload canceled.'));
    xhr.send(form);
  });
  return { promise, abort: () => xhr.abort() };
}

export function listLibrary(type, q = '', page = 1) {
  const params = new URLSearchParams({ type, page: String(page) });
  if (q.trim()) params.set('q', q.trim());
  return apiRequest(`/api/media?${params}`);
}

export function searchImages(q, provider, page = 1) {
  const params = new URLSearchParams({ q, page: String(page) });
  if (provider) params.set('provider', provider);
  return apiRequest(`/api/media/search/images?${params}`);
}

export const importSearchImage = (body) => postJson('/api/media/search/import', body);
export const generateImages = (body) => postJson('/api/media/ai/generate', body);
export const resolveYoutube = (url) => postJson('/api/media/youtube/resolve', { url });
export const addYoutube = (body) => postJson('/api/media/youtube', body);
export const updateMedia = (id, patch) => patchJson(`/api/media/${id}`, patch);
export const removeFromLibrary = (id) => apiRequest(`/api/media/${id}/library`, { method: 'DELETE' });

/** Turns a server asset into the small reference stored inside a material. */
export function toMediaBlock(asset, previous) {
  return {
    id: previous?.id ?? makeId('media'),
    mediaId: asset.id,
    type: asset.type,
    source: asset.source,
    title: asset.title ?? '',
    url: asset.url ?? '',
    thumbnailUrl: asset.thumbnailUrl ?? '',
    youtubeId: asset.youtubeId ?? '',
    mimeType: asset.mimeType ?? '',
    caption: previous?.caption ?? '',
    alt: previous?.alt ?? (asset.type === 'image' ? asset.title ?? '' : ''),
    credit: asset.author || asset.license || asset.sourceUrl
      ? {
          author: asset.author ?? '',
          authorUrl: asset.authorUrl ?? '',
          license: asset.license ?? '',
          licenseUrl: asset.licenseUrl ?? '',
          sourceUrl: asset.sourceUrl ?? '',
          provider: asset.provider ?? '',
        }
      : null,
  };
}

export function collectMediaIds(material) {
  const ids = new Set();
  (material?.sections ?? []).forEach((section) => {
    (section.media ?? []).forEach((item) => item?.mediaId && ids.add(item.mediaId));
    (section.exercises ?? []).forEach((exercise) => {
      (exercise.media ?? []).forEach((item) => item?.mediaId && ids.add(item.mediaId));
    });
  });
  return [...ids].sort();
}

/*
 * Materials are still kept in each browser's storage, so two browsers can hold
 * different copies of a material with the same id. Usage is therefore recorded
 * per browser copy; one copy never releases files another copy still shows.
 */
function usageKey(materialId) {
  let client = 'shared';
  try {
    client = localStorage.getItem('flowedu_media_client') || '';
    if (!client) {
      client = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem('flowedu_media_client', client);
    }
  } catch {
    client = 'shared';
  }
  return `${client}:${materialId}`.slice(0, 200);
}

/** Tells the server which media a material uses, so files in use are never deleted. */
export function syncMaterialMedia(materialId, mediaIds) {
  return apiRequest(`/api/media/usage/${encodeURIComponent(usageKey(materialId))}`, {
    method: 'PUT',
    body: JSON.stringify({ mediaIds }),
  });
}

export function releaseMaterialMedia(materialId) {
  return apiRequest(`/api/media/usage/${encodeURIComponent(usageKey(materialId))}`, { method: 'DELETE' }).catch(() => undefined);
}
