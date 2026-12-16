'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import { defaultT } from '@/lib/i18n/messages';
import { useI18n } from '@/components/I18nProvider';

const ConfirmContext = createContext(null);

/**
 * Provides `useConfirm()`: an async confirm dialog in the app's modal style.
 * confirm({ title, message, detail, confirmLabel }) resolves to true or false.
 */
export function ConfirmProvider({ children }) {
  const { t } = useI18n();
  const [request, setRequest] = useState(null);

  const confirm = useCallback((options) => new Promise((resolve) => {
    setRequest({ ...options, resolve });
  }), []);

  const close = useCallback((result) => {
    setRequest((current) => {
      current?.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!request) return undefined;
    function onKey(event) {
      if (event.key === 'Escape') close(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [request, close]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <ModalShell title={request.title ?? t('mb.areYouSure')} onClose={() => close(false)}>
          <div className="p-4 d-flex gap-3 align-items-start">
            <span className="flow-mb-confirm-icon">
              <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
            </span>
            <div className="min-w-0">
              <p className="mb-1 fw-semibold flow-mb-confirm-message">{request.message}</p>
              {request.detail && <div className="text-secondary small">{request.detail}</div>}
              <div className="text-secondary small mt-2">{t('mb.sureDelete')}</div>
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 p-4 border-top">
            <button type="button" className="btn btn-outline-secondary" onClick={() => close(false)}>{t('common.cancel')}</button>
            <button type="button" className="btn btn-danger" onClick={() => close(true)} autoFocus>
              {request.confirmLabel ?? t('common.delete')}
            </button>
          </div>
        </ModalShell>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  return confirm ?? (async (options) => window.confirm(`${options.title ?? defaultT('mb.areYouSure')}\n${options.message ?? ''}`));
}

export function quote(text, fallback = 'this item') {
  const value = String(text ?? '').trim();
  if (!value) return fallback;
  return `“${value.length > 80 ? `${value.slice(0, 77)}…` : value}”`;
}
