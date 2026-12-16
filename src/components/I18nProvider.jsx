'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LOCALE_COOKIE, normalizeLocale } from '@/lib/i18n/config';
import { translator } from '@/lib/i18n/messages';

const I18nContext = createContext({ locale: 'en', t: translator('en'), setLocale: () => {} });

export function writeLocaleCookie(locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

export default function I18nProvider({ locale: initial, children }) {
  const router = useRouter();
  const [locale, setLocaleState] = useState(initial);
  const t = useMemo(() => translator(locale), [locale]);

  // Switches at once on the client, stores the cookie and re-renders server
  // components in the new language. `save` also keeps it in the profile.
  const setLocale = useCallback((next, { save = true } = {}) => {
    const code = normalizeLocale(next);
    if (!code) return;
    writeLocaleCookie(code);
    document.documentElement.lang = code;
    setLocaleState(code);
    if (save) {
      fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: { language: code } }),
      }).catch(() => {});
    }
    router.refresh();
  }, [router]);

  const value = useMemo(() => ({ locale, t, setLocale }), [locale, t, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** `const { t, locale, setLocale } = useI18n();` */
export function useI18n() {
  return useContext(I18nContext);
}
