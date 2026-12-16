'use client';

import { useState } from 'react';
import ModalShell from '@/components/ModalShell';
import CoverField from '@/components/materials/CoverField';
import { DEFAULT_COVER } from '@/lib/materials';
import { useI18n } from '@/components/I18nProvider';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'A1-A2', 'B1-B2'];

/**
 * Add / edit a material's details (name, description, level, price, cover).
 * `onSubmit(values)` must return a promise: the modal closes only after it resolves,
 * and stays open with the error message when it rejects.
 */
export default function MaterialDetailsModal({ title, submitLabel, initial, showPrice = true, onSubmit, onClose }) {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [level, setLevel] = useState(initial?.level || 'A1');
  const [price, setPrice] = useState(initial?.price || 'Free');
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  const initialValues = {
    name: initial?.title ?? '',
    description: initial?.description ?? '',
    level: initial?.level || 'A1',
    price: initial?.price || 'Free',
    coverUrl: initial?.coverUrl ?? '',
  };
  const dirty = name !== initialValues.name
    || description !== initialValues.description
    || level !== initialValues.level
    || (showPrice && price !== initialValues.price)
    || coverUrl !== initialValues.coverUrl;

  function requestClose() {
    if (saving || uploading) return;
    if (dirty) setConfirmClose(true);
    else onClose();
  }

  async function submit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('mat.enterName'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        title: trimmed,
        description: description.trim(),
        level,
        ...(showPrice ? { price: price.trim() || 'Free' } : {}),
        coverUrl: coverUrl || '',
      });
    } catch (submitError) {
      setError(submitError.message || t('mat.saveOneFailed'));
      setSaving(false);
    }
  }

  const busy = saving || uploading;

  if (confirmClose) {
    return (
      <ModalShell title={t('mat.discardQ')} onClose={() => setConfirmClose(false)}>
        <div className="p-4">
          <p className="fw-semibold mb-1">{t('mat.unsaved')}</p>
          <p className="text-secondary small mb-0">{t('mat.unsavedText')}</p>
        </div>
        <div className="d-flex justify-content-end gap-2 p-4 border-top">
          <button type="button" className="btn btn-outline-secondary" onClick={() => setConfirmClose(false)} autoFocus>
            {t('mb.keepEditing')}
          </button>
          <button type="button" className="btn btn-danger" onClick={onClose}>{t('mat.discard')}</button>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell title={title} onClose={busy ? () => undefined : requestClose}>
      <form onSubmit={submit} className="p-4" noValidate>
        {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}

        <label className="flow-label" htmlFor="material-name">{t('mat.name')}</label>
        <input
          id="material-name"
          className={`form-control ${error && !name.trim() ? 'is-invalid' : ''}`}
          value={name}
          onChange={(event) => { setName(event.target.value); setError(''); }}
          placeholder={t('mat.name')}
          maxLength={200}
          autoFocus
        />

        <label className="flow-label mt-3" htmlFor="material-description">{t('mat.descriptionOptional')}</label>
        <textarea
          id="material-description"
          className="form-control"
          rows={2}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t('mat.descriptionPh')}
          maxLength={2000}
        />

        <label className="flow-label mt-3" htmlFor="material-level">{t('mb.level')}</label>
        <select id="material-level" className="form-select" value={level} onChange={(event) => setLevel(event.target.value)}>
          {LEVELS.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>

        {showPrice && (
          <>
            <label className="flow-label mt-3" htmlFor="material-price">{t('mat.price')}</label>
            <input
              id="material-price"
              className="form-control"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder={t('mat.pricePh')}
              maxLength={40}
            />
          </>
        )}

        <CoverField
          id="material-image"
          value={coverUrl}
          fallback={DEFAULT_COVER}
          shape="book"
          onChange={setCoverUrl}
          onBusyChange={setUploading}
          onError={setError}
        />

        <div className="d-flex justify-content-end gap-2 mt-4">
          <button type="button" className="btn btn-outline-secondary" onClick={requestClose} disabled={busy}>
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
