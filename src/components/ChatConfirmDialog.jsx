'use client';

import { useEffect, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import { useI18n } from '@/components/I18nProvider';

/**
 * Confirmation for destructive chat actions (delete for everyone, clear chat),
 * in the same modal style as the materials confirm dialog.
 */
export default function ChatConfirmDialog({ request, onClose }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape' && !busy) onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  // A request has one confirm button (run) or several choices (actions).
  const actions = request.actions ?? [
    { label: request.confirmLabel ?? t('common.delete'), variant: 'btn-danger', run: request.run },
  ];

  async function confirm(action) {
    setBusy(action.label);
    setError('');
    try {
      await action.run();
      onClose();
    } catch (runError) {
      setError(runError.message || t('msg.somethingWrong'));
      setBusy(false);
    }
  }

  return (
    <ModalShell title={request.title} onClose={() => { if (!busy) onClose(); }}>
      <div className="p-4 d-flex gap-3 align-items-start">
        <span className="flow-mb-confirm-icon">
          <i className={`fa-solid ${request.icon ?? 'fa-trash-can'}`} aria-hidden="true"></i>
        </span>
        <div className="min-w-0">
          <p className="mb-1 fw-semibold">{request.message}</p>
          {request.detail && <div className="text-secondary small">{request.detail}</div>}
          {error && <div className="text-danger small mt-2">{error}</div>}
        </div>
      </div>
      <div className="d-flex flex-wrap justify-content-end gap-2 p-4 border-top">
        <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={Boolean(busy)}>{t('common.cancel')}</button>
        {actions.map((action, index) => (
          <button
            key={action.label}
            type="button"
            className={`btn ${action.variant ?? 'btn-danger'}`}
            onClick={() => confirm(action)}
            disabled={Boolean(busy)}
            autoFocus={index === actions.length - 1}
          >
            {busy === action.label && <i className="fa-solid fa-spinner fa-spin me-2" aria-hidden="true"></i>}
            {action.label}
          </button>
        ))}
      </div>
    </ModalShell>
  );
}
