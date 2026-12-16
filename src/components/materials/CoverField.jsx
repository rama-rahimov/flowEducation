'use client';

import { useState } from 'react';
import { uploadCover } from '@/lib/materials';
import { getMediaConfig, validateFile } from '@/lib/media';
import { useI18n } from '@/components/I18nProvider';

/**
 * Cover picture input: uploads the picture to the media service and reports its URL.
 * `fallback` is shown in the preview while there is no own cover.
 */
export default function CoverField({ id, label: labelProp, value, fallback, shape = 'wide', onChange, onBusyChange, onError }) {
  const { t } = useI18n();
  const label = labelProp ?? t('mat.coverOptional');
  const [uploading, setUploading] = useState(false);

  async function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const config = await getMediaConfig().catch(() => null);
    const problem = validateFile(file, 'image', config);
    if (problem) {
      onError?.(problem);
      return;
    }
    setUploading(true);
    onBusyChange?.(true);
    onError?.('');
    try {
      onChange(await uploadCover(file));
    } catch (error) {
      onError?.(error.message || t('mat.coverFailed'));
    } finally {
      setUploading(false);
      onBusyChange?.(false);
    }
  }

  return (
    <>
      <label className="flow-label mt-3" htmlFor={id}>{label}</label>
      <input id={id} type="file" accept="image/*" className="form-control" onChange={pick} disabled={uploading} />
      <div className={`flow-board-preview mt-3 position-relative ${shape === 'book' ? 'flow-cover-preview-book' : ''}`}>
        <img src={value || fallback} alt={t('mat.coverPreview')} />
        {uploading && (
          <div className="flow-cover-uploading">
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
            {t('media.uploading')}
          </div>
        )}
      </div>
      {value && !uploading && (
        <button type="button" className="btn btn-link btn-sm px-0 text-decoration-none" onClick={() => onChange('')}>
          <i className="fa-solid fa-rotate-left me-1" aria-hidden="true"></i>
          {t('mat.defaultCover')}
        </button>
      )}
    </>
  );
}
