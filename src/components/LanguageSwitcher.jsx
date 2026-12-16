'use client';

import { useI18n } from '@/components/I18nProvider';
import { LOCALES, LOCALE_NAMES, LOCALE_SHORT } from '@/lib/i18n/config';

/** Compact AZ / RU / EN selector for the headers. */
export default function LanguageSwitcher({ save = false, className = '' }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <label className={`flow-lang-switch ${className}`}>
      <i className="fa-solid fa-globe" aria-hidden="true"></i>
      <span className="visually-hidden">{t('lang.label')}</span>
      <select
        value={locale}
        onChange={(event) => setLocale(event.target.value, { save })}
        aria-label={t('lang.label')}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code} title={LOCALE_NAMES[code]}>{LOCALE_SHORT[code]}</option>
        ))}
      </select>
    </label>
  );
}
