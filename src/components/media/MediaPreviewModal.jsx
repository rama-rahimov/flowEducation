'use client';

import { useEffect, useRef } from 'react';
import { formatBytes } from '@/lib/media';
import { useI18n } from '@/components/I18nProvider';

/**
 * Full-size viewer for one Media Library item: a lightbox for images, a player for
 * uploaded videos (native controls: play/pause, volume, fullscreen) and the YouTube
 * embed player for YouTube videos. Viewing never changes the item or any material.
 * Closes with the close button, Escape, or a click outside the media.
 */
export default function MediaPreviewModal({ item, onClose, onPrev, onNext, position }) {
  const { t } = useI18n();
  const closeButton = useRef(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowLeft' && onPrev) onPrev();
      else if (event.key === 'ArrowRight' && onNext) onNext();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onPrev, onNext]);

  if (!item) return null;
  const isVideo = item.type === 'video';
  const meta = [
    item.youtubeId ? 'YouTube' : null,
    item.width && item.height ? `${item.width} × ${item.height}` : null,
    item.sizeBytes ? formatBytes(item.sizeBytes) : null,
  ].filter(Boolean).join(' · ');

  let body;
  if (isVideo && item.youtubeId) {
    body = (
      <div className="flow-media-viewer-embed">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${item.youtubeId}?rel=0&autoplay=1`}
          title={item.title || t('media.youtubeVideo')}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        ></iframe>
      </div>
    );
  } else if (!item.url) {
    body = (
      <div className="flow-media-unavailable">
        <i className={`fa-solid ${isVideo ? 'fa-video-slash' : 'fa-image'}`} aria-hidden="true"></i>
        <span>This {isVideo ? 'video' : 'image'} is not available.</span>
      </div>
    );
  } else if (isVideo) {
    body = (
      // eslint-disable-next-line jsx-a11y/media-has-caption
      <video key={item.id} className="flow-media-viewer-video" controls autoPlay playsInline preload="metadata">
        <source src={item.url} type={item.mimeType || undefined} />
      </video>
    );
  } else {
    body = <img key={item.id} className="flow-media-viewer-image" src={item.url} alt={item.title || ''} />;
  }

  return (
    <div className="flow-media-viewer" role="dialog" aria-modal="true" aria-label={item.title || (isVideo ? t('mat.type.video') : t('mat.type.image'))} onClick={onClose}>
      <div className="flow-media-viewer-top" onClick={(event) => event.stopPropagation()}>
        <div className="flow-media-viewer-title">
          <span className="fw-semibold text-truncate">{item.title || t('mb.untitled')}</span>
          {(meta || position) && <span className="flow-media-viewer-meta">{[position, meta].filter(Boolean).join(' · ')}</span>}
        </div>
        <button ref={closeButton} type="button" className="flow-media-viewer-close" onClick={onClose} aria-label={t('media.closePreview')} title={t('media.closeEsc')}>
          <i className="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>

      <div className={`flow-media-viewer-stage ${isVideo ? 'video' : 'image'}`}>
        <div className="flow-media-viewer-content">
          {/* Clicks on the media itself keep the preview open; clicks around it close it. */}
          <div className="flow-media-viewer-media" onClick={(event) => event.stopPropagation()}>
            {body}
          </div>
        </div>
      </div>

      {onPrev && (
        <button type="button" className="flow-media-viewer-nav prev" onClick={(event) => { event.stopPropagation(); onPrev(); }} aria-label={t('media.previous')}>
          <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
        </button>
      )}
      {onNext && (
        <button type="button" className="flow-media-viewer-nav next" onClick={(event) => { event.stopPropagation(); onNext(); }} aria-label={t('common.next')}>
          <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
        </button>
      )}
    </div>
  );
}
