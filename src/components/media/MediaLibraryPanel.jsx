'use client';

import { useCallback, useEffect, useState } from 'react';
import { quote, useConfirm } from '@/components/material-builder/ConfirmDialog';
import MediaPreviewModal from '@/components/media/MediaPreviewModal';
import { formatBytes, listLibrary, removeFromLibrary } from '@/lib/media';
import { useI18n } from '@/components/I18nProvider';

const SOURCE_LABELS = {
  upload: 'media.src.upload',
  search: 'media.src.search',
  ai: 'media.src.ai',
  youtube: 'media.src.youtube',
};

function MediaThumb({ item }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flow-media-thumb-missing" title={t('media.fileUnavailable')}>
        <i className="fa-solid fa-image" aria-hidden="true"></i>
        <span>{t('media.notAvailable')}</span>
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
  const { t } = useI18n();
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
      setError(loadError.message || t('media.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [kind, term]);

  useEffect(() => {
    load(1, false);
  }, [load, refreshKey]);

  async function remove(item) {
    const ok = await confirm({
      title: t('media.removeFromLibraryQ'),
      message: t('media.willRemoveLibrary', { item: quote(item.title, t('media.thisFile')) }),
      detail: item.usageCount
        ? t('media.usedIn', { count: item.usageCount })
        : t('media.unused'),
      confirmLabel: t('mb.remove'),
    });
    if (!ok) return;
    try {
      await removeFromLibrary(item.id);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setTotal((current) => Math.max(0, current - 1));
      setNotice(t('media.removed', { item: quote(item.title, t('media.theFile')) }));
    } catch (removeError) {
      setError(removeError.message || t('media.removeFailed'));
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
          placeholder={t(kind === 'video' ? 'media.searchVideos' : 'media.searchImages')}
          aria-label={t('media.searchLibrary')}
        />
      </div>
      {notice && <div className="alert alert-success py-2 small">{notice}</div>}
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {!loading && items.length === 0 ? (
        <div className="flow-empty-materials">
          <div>
            <i className={`fa-solid ${kind === 'video' ? 'fa-film' : 'fa-images'} fa-2x mb-2`} aria-hidden="true"></i>
            <div>{term ? t('media.noMatch') : t(kind === 'video' ? 'media.noVideos' : 'media.noImages')}</div>
            {!term && <div className="small">{t('media.saveHint')}</div>}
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
                aria-label={mode === 'select' ? undefined : t('media.open', { item: item.title || (item.type === 'video' ? t('mat.type.video') : t('mat.type.image')) })}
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
                  <span className="flow-media-card-title" title={item.title}>{item.title || t('mb.untitled')}</span>
                  <span className="flow-media-card-meta">
                    {SOURCE_LABELS[item.source] ? t(SOURCE_LABELS[item.source]) : item.source}
                    {item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ''}
                    {item.usageCount ? ` · ${t('media.inMaterials', { count: item.usageCount })}` : ''}
                  </span>
                </span>
              </button>
              {mode === 'manage' && (
                <button
                  type="button"
                  className="flow-mb-icon-button danger flow-media-card-remove"
                  onClick={() => remove(item)}
                  aria-label={t('media.removeItem', { item: item.title })}
                  title={t('media.removeFromLibrary')}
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
          {t('common.loading')}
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
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => load(page + 1, true)}>{t('media.loadMore')}</button>
        </div>
      )}
    </div>
  );
}
