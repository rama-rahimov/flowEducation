'use client';

import { useState } from 'react';
import { ConfirmProvider } from '@/components/material-builder/ConfirmDialog';
import MediaLibraryPanel from '@/components/media/MediaLibraryPanel';
import MediaPickerModal from '@/components/media/MediaPickerModal';

/** Materials → Media Library: images and videos are kept in separate tabs. */
export default function MediaLibraryView() {
  const [kind, setKind] = useState('image');
  const [adding, setAdding] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <ConfirmProvider>
      <div className="flow-card p-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <div className="flow-mb-segmented flow-media-kind-tabs w-auto" role="tablist" aria-label="Media type">
            <button type="button" role="tab" aria-selected={kind === 'image'} className={kind === 'image' ? 'active' : ''} onClick={() => setKind('image')}>
              <i className="fa-solid fa-image me-1" aria-hidden="true"></i>
              Images
            </button>
            <button type="button" role="tab" aria-selected={kind === 'video'} className={kind === 'video' ? 'active' : ''} onClick={() => setKind('video')}>
              <i className="fa-solid fa-film me-1" aria-hidden="true"></i>
              Videos
            </button>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setAdding(true)}>
            <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>
            {kind === 'video' ? 'Add video' : 'Add image'}
          </button>
        </div>
        <MediaLibraryPanel key={kind} kind={kind} mode="manage" refreshKey={refreshKey} />
      </div>
      {adding && (
        <MediaPickerModal
          kind={kind}
          title={kind === 'video' ? 'Add video to the library' : 'Add image to the library'}
          forceLibrary
          onPick={() => {
            setAdding(false);
            setRefreshKey((value) => value + 1);
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </ConfirmProvider>
  );
}
