'use client';

import { useState } from 'react';
import { useI18n } from '@/components/I18nProvider';

export function MediaCredit({ credit, compact = false }) {
  const { t } = useI18n();
  if (!credit || (!credit.author && !credit.license && !credit.sourceUrl)) return null;
  const author = credit.author
    ? credit.authorUrl
      ? <a href={credit.authorUrl} target="_blank" rel="noopener noreferrer">{credit.author}</a>
      : credit.author
    : null;
  const license = credit.license
    ? credit.licenseUrl
      ? <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{credit.license}</a>
      : credit.license
    : null;
  return (
    <span className={`flow-media-credit ${compact ? 'compact' : ''}`}>
      {author && <>{credit.provider === 'youtube' ? t('media.channel') : t('media.by')}{author}</>}
      {author && license && ' · '}
      {license}
      {credit.sourceUrl && (
        <>
          {(author || license) && ' · '}
          <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">{t('media.sourceLink')}</a>
        </>
      )}
    </span>
  );
}

function Unavailable({ type }) {
  const { t } = useI18n();
  return (
    <div className="flow-media-unavailable">
      <i className={`fa-solid ${type === 'video' ? 'fa-video-slash' : 'fa-image'}`} aria-hidden="true"></i>
      <span>{t(type === 'video' ? 'media.videoUnavailable' : 'media.imageUnavailable')}</span>
    </div>
  );
}

/** Shows one media block from a material: image, uploaded video or YouTube video. */
export function MediaView({ item }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  if (!item) return null;

  let body;
  if (item.youtubeId) {
    body = (
      <div className="flow-media-embed">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${item.youtubeId}?rel=0`}
          title={item.title || t('media.youtubeVideo')}
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        ></iframe>
      </div>
    );
  } else if (failed || !item.url) {
    body = <Unavailable type={item.type} />;
  } else if (item.type === 'video') {
    body = (
      <video className="flow-media-video" controls preload="metadata" playsInline onError={() => setFailed(true)}>
        <source src={item.url} type={item.mimeType || undefined} />
      </video>
    );
  } else {
    body = (
      <img
        className="flow-media-image"
        src={item.url}
        alt={item.alt || item.caption || item.title || ''}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <figure className="flow-media-figure">
      {body}
      {(item.caption || item.credit) && (
        <figcaption>
          {item.caption && <span className="flow-media-caption">{item.caption}</span>}
          <MediaCredit credit={item.credit} />
        </figcaption>
      )}
    </figure>
  );
}

/** All media of a section or an exercise, as shown to students. */
export function MediaGallery({ items }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) return null;
  return (
    <div className={`flow-media-gallery ${list.length > 1 ? 'multiple' : ''}`}>
      {list.map((item) => <MediaView key={item.id} item={item} />)}
    </div>
  );
}
