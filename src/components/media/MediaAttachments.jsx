'use client';

import { useState } from 'react';
import { quote, useConfirm } from '@/components/material-builder/ConfirmDialog';
import MediaPickerModal from '@/components/media/MediaPickerModal';
import { MediaView } from '@/components/media/MediaView';
import { moveItem } from '@/lib/lesson-content';
import { toMediaBlock } from '@/lib/media';

/**
 * Images and videos attached to a section or an exercise in the editor.
 * Stored as `media: []` on the section / exercise; everything else stays as it was.
 */
export default function MediaAttachments({ items, onChange, label = 'Media' }) {
  const confirm = useConfirm();
  const list = Array.isArray(items) ? items : [];
  const [picker, setPicker] = useState(null); // { kind, replaceId }

  function pick(asset) {
    if (picker?.replaceId) {
      onChange(list.map((item) => (item.id === picker.replaceId ? toMediaBlock(asset, item) : item)));
    } else {
      onChange([...list, toMediaBlock(asset)]);
    }
    setPicker(null);
  }

  function patch(id, value) {
    onChange(list.map((item) => (item.id === id ? { ...item, ...value } : item)));
  }

  async function remove(item, index) {
    const kind = item.type === 'video' ? 'video' : 'image';
    const ok = await confirm({
      title: `Remove ${kind}?`,
      message: `The ${kind} ${quote(item.title, `#${index + 1}`)} will be removed from here.`,
      detail: 'Other materials and your Media Library are not affected.',
      confirmLabel: 'Remove',
    });
    if (ok) onChange(list.filter((entry) => entry.id !== item.id));
  }

  return (
    <div className="flow-media-attachments" onClick={(event) => event.stopPropagation()}>
      <div className="flow-media-attachments-head">
        <span className="flow-label mb-0">{label}</span>
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPicker({ kind: 'image' })}>
            <i className="fa-solid fa-image me-1" aria-hidden="true"></i>
            Add image
          </button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPicker({ kind: 'video' })}>
            <i className="fa-solid fa-film me-1" aria-hidden="true"></i>
            Add video
          </button>
        </div>
      </div>

      {list.length > 0 && (
        <div className="flow-media-attachment-list">
          {list.map((item, index) => (
            <div className="flow-media-attachment" key={item.id}>
              <div className="flow-media-attachment-preview">
                <MediaView item={{ ...item, caption: '', credit: null }} />
              </div>
              <div className="flow-media-attachment-body">
                <div className="d-flex align-items-center gap-2">
                  <span className="flow-mb-badge">
                    <i className={`fa-solid ${item.youtubeId ? 'fa-play' : item.type === 'video' ? 'fa-film' : 'fa-image'} me-1`} aria-hidden="true"></i>
                    {item.youtubeId ? 'YouTube' : item.type === 'video' ? 'Video' : 'Image'}
                  </span>
                  <span className="small fw-semibold text-truncate flex-grow-1" title={item.title}>{item.title || 'Untitled'}</span>
                  <button
                    type="button"
                    className="flow-mb-icon-button"
                    onClick={() => onChange(moveItem(list, index, index - 1))}
                    disabled={index === 0}
                    aria-label="Move up"
                    title="Move up"
                  >
                    <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    className="flow-mb-icon-button"
                    onClick={() => setPicker({ kind: item.type === 'video' ? 'video' : 'image', replaceId: item.id })}
                    aria-label="Replace"
                    title="Replace"
                  >
                    <i className="fa-solid fa-arrows-rotate" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    className="flow-mb-icon-button danger"
                    onClick={() => remove(item, index)}
                    aria-label="Remove"
                    title="Remove"
                  >
                    <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
                  </button>
                </div>
                <input
                  className="form-control form-control-sm mt-2"
                  value={item.caption ?? ''}
                  onChange={(event) => patch(item.id, { caption: event.target.value })}
                  placeholder="Caption the student sees (optional)"
                  aria-label="Caption"
                  maxLength={300}
                />
                {item.type === 'image' && (
                  <input
                    className="form-control form-control-sm mt-2"
                    value={item.alt ?? ''}
                    onChange={(event) => patch(item.id, { alt: event.target.value })}
                    placeholder="Short description for screen readers"
                    aria-label="Alternative text"
                    maxLength={300}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {picker && (
        <MediaPickerModal
          kind={picker.kind}
          title={picker.replaceId ? `Replace ${picker.kind}` : undefined}
          onPick={pick}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}
