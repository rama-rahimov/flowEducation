'use client';

import { useCallback, useEffect, useState } from 'react';
import { quote, useConfirm } from '@/components/material-builder/ConfirmDialog';
import MediaPreviewModal from '@/components/media/MediaPreviewModal';
import { formatBytes, listLibrary, removeFromLibrary } from '@/lib/media';

const SOURCE_LABELS = {
  upload: 'Uploaded',
  search: 'From search',
  ai: 'AI-generated',
  youtube: 'YouTube',
};

function MediaThumb({ item }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flow-media-thumb-missing" title="The file is not available">
        <i className="fa-solid fa-image" aria-hidden="true"></i>
        <span>Not available</span>
      </span>
    );
  }
  if (item.thumbnailUrl) return <img src={item.thumbnailUrl} alt="" loading="lazy" onError={() => setFailed(true)} />;
  if (item.type === 'video' && item.url) return <video src={`${item.url}#t=0.5`} preload="metadata" muted playsInline />;
  return <i className={`fa-solid ${item.type === 'video' ? 'fa-film' : 'fa-image'}`} aria-hidden="true"></i>;
}

/**
 * The teacher's Media Library for one kind (images or videos, never mixed).
 * mode "select": click a card to pick it. mode "manage": cards can be removed.
 */
export default function MediaLibraryPanel({ kind, mode = 'select', selectedId, onSelect, refreshKey = 0 }) {
  const confirm = useConfirm();
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewIndex, setPreviewIndex] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(query), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(async (nextPage, append) => {
    setLoading(true);
    setError('');
    try {
      const data = await listLibrary(kind, term, nextPage);
      setItems((current) => (append ? [...current, ...data.items] : data.items));
      setTotal(data.total);
      setPage(nextPage);
    } catch (loadError) {
      setError(loadError.message || 'Could not load the Media Library.');
    } finally {
      setLoading(false);
    }
  }, [kind, term]);

  useEffect(() => {
    load(1, false);
  }, [load, refreshKey]);

  async function remove(item) {
    const ok = await confirm({
      title: 'Remove from Media Library?',
      message: `${quote(item.title, 'This file')} will be removed from your Media Library.`,
      detail: item.usageCount
        ? `It is used in ${item.usageCount} material${item.usageCount === 1 ? '' : 's'}. Those materials keep showing it; the file is deleted only when no material uses it.`
        : 'No material uses it, so the file will be deleted from storage after a short grace period.',
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    try {
      await removeFromLibrary(item.id);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setTotal((current) => Math.max(0, current - 1));
      setNotice(`${quote(item.title, 'The file')} was removed from the library.`);
    } catch (removeError) {
      setError(removeError.message || 'Could not remove the file.');
    }
  }

  return (
    <div className="flow-media-library">
      <div className="flow-student-search mb-3">
        <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
        <input
          className="form-control"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${kind === 'video' ? 'videos' : 'images'} by name`}
          aria-label="Search the Media Library"
        />
      </div>
      {notice && <div className="alert alert-success py-2 small">{notice}</div>}
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {!loading && items.length === 0 ? (
        <div className="flow-empty-materials">
          <div>
            <i className={`fa-solid ${kind === 'video' ? 'fa-film' : 'fa-images'} fa-2x mb-2`} aria-hidden="true"></i>
            <div>{term ? 'Nothing matches your search.' : `No ${kind === 'video' ? 'videos' : 'images'} in your Media Library yet.`}</div>
            {!term && <div className="small">Turn on “Save to Media Library” when you add one to reuse it later.</div>}
          </div>
        </div>
      ) : (
        <div className="flow-media-grid">
          {items.map((item) => (
            <div key={item.id} className={`flow-media-card ${selectedId === item.id ? 'selected' : ''}`}>
              <button
                type="button"
                className={`flow-media-card-main ${mode === 'select' ? '' : 'viewable'}`}
                onClick={() => (mode === 'select' ? onSelect?.(item) : setPreviewIndex(items.indexOf(item)))}
                aria-pressed={mode === 'select' ? selectedId === item.id : undefined}
                aria-label={mode === 'select' ? undefined : `Open ${item.title || (item.type === 'video' ? 'video' : 'image')}`}
              >
                <span className="flow-media-thumb">
                  <MediaThumb item={item} />
                  {item.type === 'video' && (
                    <span className="flow-media-thumb-badge">
                      <i className={`fa-${item.youtubeId ? 'brands fa-youtube' : 'solid fa-play'}`} aria-hidden="true"></i>
                    </span>
                  )}
                </span>
                <span className="flow-media-card-text">
                  <span className="flow-media-card-title" title={item.title}>{item.title || 'Untitled'}</span>
                  <span className="flow-media-card-meta">
                    {SOURCE_LABELS[item.source] ?? item.source}
                    {item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ''}
                    {item.usageCount ? ` · in ${item.usageCount} material${item.usageCount === 1 ? '' : 's'}` : ''}
                  </span>
                </span>
              </button>
              {mode === 'manage' && (
                <button
                  type="button"
                  className="flow-mb-icon-button danger flow-media-card-remove"
                  onClick={() => remove(item)}
                  aria-label={`Remove ${item.title} from the library`}
                  title="Remove from library"
                >
                  <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {loading && (
        <div className="text-center text-secondary small py-3">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
          Loading…
        </div>
      )}
      {previewIndex !== null && items[previewIndex] && (
        <MediaPreviewModal
          item={items[previewIndex]}
          position={items.length > 1 ? `${previewIndex + 1} of ${items.length}` : ''}
          onClose={() => setPreviewIndex(null)}
          onPrev={previewIndex > 0 ? () => setPreviewIndex(previewIndex - 1) : null}
          onNext={previewIndex < items.length - 1 ? () => setPreviewIndex(previewIndex + 1) : null}
        />
      )}
      {!loading && items.length < total && (
        <div className="text-center mt-3">
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => load(page + 1, true)}>Load more</button>
        </div>
      )}
    </div>
  );
}
