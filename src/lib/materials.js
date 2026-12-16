'use client';

import { apiRequest, deleteJson, patchJson, postJson } from '@/lib/client-api';
import { releaseMaterialMedia, uploadMedia } from '@/lib/media';

/*
 * Materials and boards live in the database (api/src/materials).
 * Older versions kept them in this browser's localStorage; importLegacyData()
 * moves that data to the server once, without deleting the browser copy.
 */

export const DEFAULT_COVER = '/covers/material-default.svg';
export const DEFAULT_BOARD_COVER = '/boards/board-a2.svg';

export const listMaterials = () => apiRequest('/api/materials');
export const getMaterial = (id) => apiRequest(`/api/materials/${encodeURIComponent(id)}`);
export const createMaterial = (body) => postJson('/api/materials', body);
export const updateMaterial = (id, patch) => patchJson(`/api/materials/${encodeURIComponent(id)}`, patch);
export const publishMaterial = (id) => postJson(`/api/materials/${encodeURIComponent(id)}/publish`);
export const deleteMaterial = (id) => deleteJson(`/api/materials/${encodeURIComponent(id)}`);

export const listCatalog = () => apiRequest('/api/materials/catalog');
export const copyCatalogMaterial = (id, title) => postJson(`/api/materials/catalog/${encodeURIComponent(id)}/copy`, title ? { title } : {});

export const adminListMaterials = () => apiRequest('/api/admin/materials');
export const adminCreateMaterial = (body) => postJson('/api/admin/materials', body);
export const adminUpdateMaterial = (id, patch) => patchJson(`/api/admin/materials/${encodeURIComponent(id)}`, patch);
export const adminPublishMaterial = (id) => postJson(`/api/admin/materials/${encodeURIComponent(id)}/publish`);
export const adminUnpublishMaterial = (id) => postJson(`/api/admin/materials/${encodeURIComponent(id)}/unpublish`);
export const adminDeleteMaterial = (id) => deleteJson(`/api/admin/materials/${encodeURIComponent(id)}`);

/** Materials and boards chosen for a class (in the database since 2026-12-08). */
export const listClassMaterials = (classId) => apiRequest(`/api/classes/${encodeURIComponent(classId)}/materials`);
export const saveClassMaterials = (classId, items) => apiRequest(`/api/classes/${encodeURIComponent(classId)}/materials`, {
  method: 'PUT',
  body: JSON.stringify({
    items: items.map((item) => (item.source === 'board' || item.kind === 'board' ? { boardId: item.id } : { materialId: item.id })),
  }),
});

export const listBoards = () => apiRequest('/api/boards');
export const getBoard = (id) => apiRequest(`/api/boards/${encodeURIComponent(id)}`);
export const createBoard = (body) => postJson('/api/boards', body);
export const updateBoard = (id, patch) => patchJson(`/api/boards/${encodeURIComponent(id)}`, patch);
export const deleteBoard = (id) => deleteJson(`/api/boards/${encodeURIComponent(id)}`);

/** Uploads a cover picture to the media service (not into the library) and returns its URL. */
export async function uploadCover(file) {
  const asset = await uploadMedia(file, 'image', { title: file.name, saveToLibrary: false }).promise;
  if (!asset?.url) throw new Error('The cover could not be uploaded.');
  return asset.url;
}

// ------------------------------------------------------------------ one-time import

const MATERIALS_KEY = 'flowedu_my_materials';
const BOARDS_KEY = 'flowedu_boards';
const IMPORTED_KEY = 'flowedu_db_import_v1';

/** Boards the old version created by itself; they are skipped unless the teacher used them. */
const AUTO_BOARDS = {
  'board-a2': 'Board 1',
  'board-private': 'Private lessons',
  'board-warmup': 'Warm-up',
};

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

async function dataUrlToFile(dataUrl, name) {
  const blob = await (await fetch(dataUrl)).blob();
  const extension = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  return new File([blob], `${name}.${extension}`, { type: blob.type });
}

/** Moves an inline picture to the media service; keeps it inline if that is not possible. */
async function portableCover(image, name) {
  if (!image || typeof image !== 'string') return '';
  if (!image.startsWith('data:')) return image;
  try {
    return await uploadCover(await dataUrlToFile(image, name));
  } catch {
    return image;
  }
}

function legacyMaterialPayload(item, coverUrl) {
  const type = String(item.type ?? '').toLowerCase();
  const isLesson = item.kind === 'lesson' || Array.isArray(item.sections) || !['text', 'link', 'file'].includes(type);
  return {
    legacyId: String(item.id).slice(0, 200),
    title: String(item.title ?? ''),
    kind: isLesson ? 'lesson' : type,
    coverUrl,
    description: typeof item.description === 'string' ? item.description : undefined,
    level: typeof item.level === 'string' ? item.level : undefined,
    price: typeof item.price === 'string' ? item.price : undefined,
    sections: isLesson ? (Array.isArray(item.sections) ? item.sections : []) : undefined,
    body: !isLesson && typeof item.content === 'string' ? item.content : undefined,
    fileName: typeof item.fileName === 'string' ? item.fileName : undefined,
    status: item.status === 'published' ? 'published' : 'draft',
    publishedAt: typeof item.publishedAt === 'string' ? item.publishedAt : undefined,
  };
}

/** Rewrites class material selections that point at old browser ids. */
function remapClassSelections(idMap) {
  if (!Object.keys(idMap).length) return;
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key?.startsWith('flowedu_class_materials_')) continue;
    const list = readJson(key, null);
    if (!Array.isArray(list)) continue;
    const next = list.map((entry) => {
      if (typeof entry === 'string') return idMap[entry] ?? entry;
      if (entry && idMap[entry.id]) return { ...entry, id: idMap[entry.id] };
      return entry;
    });
    localStorage.setItem(key, JSON.stringify(next));
  }
}

let importPromise = null;

/**
 * Imports this browser's old materials and boards into the signed-in teacher's account.
 * Runs once per browser; items that failed are retried next time. Returns the number of items moved.
 */
export function importLegacyData() {
  if (typeof window === 'undefined') return Promise.resolve(0);
  if (!importPromise) {
    importPromise = runImport().catch((error) => {
      importPromise = null;
      throw error;
    });
  }
  return importPromise;
}

async function runImport() {
  if (localStorage.getItem(IMPORTED_KEY) === 'done') return 0;
  const idMap = {};
  let moved = 0;
  let failed = 0;

  const materials = readJson(MATERIALS_KEY, []);
  if (Array.isArray(materials)) {
    for (const item of materials.filter((entry) => entry && entry.id)) {
      const cover = item.image && item.image !== DEFAULT_COVER ? await portableCover(item.image, 'cover') : '';
      try {
        const { items } = await postJson('/api/materials/import', { items: [legacyMaterialPayload(item, cover)] });
        if (items?.[0]) {
          idMap[item.id] = items[0].id;
          moved += 1;
          releaseMaterialMedia(item.id);
        }
      } catch {
        failed += 1;
      }
    }
  }

  const boards = readJson(BOARDS_KEY, []);
  if (Array.isArray(boards)) {
    for (const board of boards.filter((entry) => entry && entry.id)) {
      const elements = readJson(`flowedu_board_${board.id}`, []);
      const untouchedAuto = AUTO_BOARDS[board.id] === board.title
        && (!Array.isArray(elements) || elements.length === 0);
      if (untouchedAuto) continue;
      const cover = board.image && !String(board.image).startsWith('/boards/') ? await portableCover(board.image, 'board') : '';
      try {
        const { items } = await postJson('/api/boards/import', {
          items: [{ legacyId: String(board.id).slice(0, 200), title: String(board.title ?? ''), coverUrl: cover, elements: Array.isArray(elements) ? elements : [] }],
        });
        if (items?.[0]) {
          idMap[board.id] = items[0].id;
          moved += 1;
        }
      } catch {
        failed += 1;
      }
    }
  }

  remapClassSelections(idMap);
  // Items that failed are tried again next time; the ones already moved are not duplicated.
  if (!failed) localStorage.setItem(IMPORTED_KEY, 'done');
  return moved;
}

/**
 * A material's type ("Lesson", "Text", "Board"…) in the interface language.
 * Types are stored in English; unknown ones are shown as they are.
 */
export function materialTypeLabel(type, t) {
  if (!type || !t) return type ?? '';
  const key = `mat.type.${String(type).toLowerCase()}`;
  const value = t(key);
  return value === key ? type : value;
}
