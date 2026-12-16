'use client';

import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { LOCALES, LOCALE_NAMES, LOCALE_SHORT } from '@/lib/i18n/config';

/** Compact AZ / RU / EN selector for the headers: a button with a small menu. */
export default function LanguageSwitcher({ save = false, className = '' }) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function handleClick(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    }
    function handleKey(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('touchstart', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('touchstart', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  function choose(code) {
    setOpen(false);
    if (code !== locale) setLocale(code, { save });
  }

  return (
    <div className={`flow-lang-switch ${className}`} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="flow-lang-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('lang.label')}: ${LOCALE_NAMES[locale]}`}
        onClick={() => setOpen((value) => !value)}
      >
        <i className="fa-solid fa-globe" aria-hidden="true"></i>
        <span className="flow-lang-code">{LOCALE_SHORT[locale]}</span>
        <i className={`fa-solid fa-chevron-down flow-lang-chevron${open ? ' open' : ''}`} aria-hidden="true"></i>
      </button>
      <div className={`flow-lang-menu${open ? ' open' : ''}`} role="menu" aria-label={t('lang.label')}>
        {LOCALES.map((code) => {
          const active = code === locale;
          return (
            <button
              key={code}
              type="button"
              role="menuitemradio"
              aria-checked={active}
              tabIndex={open ? 0 : -1}
              className={`flow-lang-option${active ? ' active' : ''}`}
              lang={code}
              onClick={() => choose(code)}
            >
              <span className="flow-lang-badge">{LOCALE_SHORT[code]}</span>
              <span className="flow-lang-name">{LOCALE_NAMES[code]}</span>
              {active && <i className="fa-solid fa-check flow-lang-check" aria-hidden="true"></i>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
