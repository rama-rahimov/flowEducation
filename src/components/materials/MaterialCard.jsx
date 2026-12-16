'use client';

import Link from 'next/link';
import { DEFAULT_COVER } from '@/lib/materials';
import { defaultT } from '@/lib/i18n/messages';

export function sectionLabel(item, t = defaultT) {
  const count = Number(item?.sectionCount) || 0;
  return t('mat.sectionCount', { count });
}

export function statusLabel(item, t = defaultT) {
  if (item.status !== 'published') return { text: t('mb.draft'), tone: 'draft' };
  return item.unpublishedChanges ? { text: t('mb.publishedEdited'), tone: 'edited' } : { text: t('mb.publishedState'), tone: 'published' };
}

/**
 * One material shown as a book cover: cover picture, title, short description and
 * a meta line. Used for My materials, the teacher catalog and the Admin Panel.
 */
export default function MaterialCard({ item, href, status, meta, menu, footer }) {
  const cover = item.image || item.coverUrl || DEFAULT_COVER;
  const ownCover = Boolean(item.image || item.coverUrl);
  return (
    <div className="flow-card h-100 overflow-hidden flow-board-card flow-material-card position-relative">
      <Link href={href} className="flow-board-link flow-material-card-link text-decoration-none">
        <span className={`flow-material-cover ${ownCover ? 'own' : 'default'}`}>
          <img src={cover} alt="" loading="lazy" />
          {status && <span className={`flow-material-status ${status.tone}`}>{status.text}</span>}
        </span>
        <span className="flow-material-body">
          <span className="flow-material-title" title={item.title}>{item.title}</span>
          {item.description && <span className="flow-material-description">{item.description}</span>}
          <span className="flow-material-meta">
            {meta}
            {item.level && <span className="flow-badge-soft">{item.level}</span>}
          </span>
        </span>
      </Link>
      {footer && <div className="flow-material-footer">{footer}</div>}
      {menu}
    </div>
  );
}
