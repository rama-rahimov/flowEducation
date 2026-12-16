'use client';

import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';

export default function CallMenu({ onStart, disabled = false, label }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef(null);

  useEffect(() => {
    function close(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }

    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <div className="flow-call-menu" ref={root}>
      <button
        type="button"
        className="btn btn-sm btn-primary flow-call-button"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <i className="fa-solid fa-phone" aria-hidden="true"></i>
        {label ?? t('call.call')}
      </button>

      {open && (
        <div className="flow-call-options" role="menu">
          <button
            type="button"
            role="menuitem"
            className="flow-call-option"
            onClick={() => {
              setOpen(false);
              onStart('video');
            }}
          >
            <i className="fa-solid fa-video" aria-hidden="true"></i>
            <span>{t('call.video')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="flow-call-option"
            onClick={() => {
              setOpen(false);
              onStart('audio');
            }}
          >
            <i className="fa-solid fa-microphone" aria-hidden="true"></i>
            <span>{t('call.audio')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
