// Interface languages. The choice lives in the `flowedu_lang` cookie (so server
// components render in it) and, for signed-in users, in preferences.language.
// Without a choice the browser's Accept-Language decides (az / ru / en);
// anything else falls back to English.

export const LOCALES = ['az', 'ru', 'en'];
export const DEFAULT_LOCALE = 'en';
export const LOCALE_COOKIE = 'flowedu_lang';

export const LOCALE_NAMES = {
  az: 'Azərbaycanca',
  ru: 'Русский',
  en: 'English',
};

export const LOCALE_SHORT = { az: 'AZ', ru: 'RU', en: 'EN' };

export function normalizeLocale(value) {
  const code = String(value ?? '').toLowerCase().slice(0, 2);
  return LOCALES.includes(code) ? code : null;
}

/** First supported language from an Accept-Language header, by its weight. */
export function localeFromAcceptLanguage(header) {
  const ranked = String(header ?? '')
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.find((item) => item.trim().startsWith('q='));
      return { tag, q: q ? Number(q.trim().slice(2)) || 0 : 1 };
    })
    .filter((item) => item.tag)
    .sort((a, b) => b.q - a.q);
  for (const item of ranked) {
    const code = normalizeLocale(item.tag);
    if (code) return code;
  }
  return null;
}

/** Locale for date/number formatting. */
export function intlLocale(locale) {
  return { az: 'az-Latn-AZ', ru: 'ru-RU', en: 'en-GB' }[locale] ?? 'en-GB';
}
