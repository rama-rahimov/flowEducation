'use client';

import { useState } from 'react';
import ModalShell from '@/components/ModalShell';
import CoverField from '@/components/materials/CoverField';
import { DEFAULT_BOARD_COVER } from '@/lib/materials';
import { useI18n } from '@/components/I18nProvider';

/**
 * Create / edit a board. The name is required (spaces alone do not count);
 * the server checks it again. The modal closes only after the server saved the board.
 */
export default function BoardFormModal({ title, submitLabel, initial, onSubmit, onClose }) {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.title ?? '');
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('mat.enterBoardName'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({ title: trimmed, coverUrl: coverUrl || '' });
    } catch (submitError) {
      setError(submitError.message || t('mat.boardSaveFailed'));
      setSaving(false);
    }
  }

  const busy = saving || uploading;

  return (
    <ModalShell title={title} onClose={busy ? () => undefined : onClose}>
      <form onSubmit={submit} className="p-4" noValidate>
        {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}

        <label className="flow-label" htmlFor="board-name">{t('mat.boardName')}</label>
        <input
          id="board-name"
          className={`form-control ${error && !name.trim() ? 'is-invalid' : ''}`}
          value={name}
          onChange={(event) => { setName(event.target.value); setError(''); }}
          placeholder={t('mat.boardNamePh')}
          maxLength={200}
          autoFocus
        />

        <CoverField
          id="board-image"
          value={coverUrl}
          fallback={DEFAULT_BOARD_COVER}
          onChange={setCoverUrl}
          onBusyChange={setUploading}
          onError={setError}
        />

        <div className="d-flex justify-content-end gap-2 mt-4">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
            {submitLabel}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
