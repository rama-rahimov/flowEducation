import { cookies, headers } from 'next/headers';
import { DEFAULT_LOCALE, LOCALE_COOKIE, localeFromAcceptLanguage, normalizeLocale } from './config';
import { translator } from './messages';

/** The interface language for this request: cookie → browser → English. */
export async function getLocale() {
  const cookieStore = await cookies();
  const saved = normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);
  if (saved) return saved;
  const headerList = await headers();
  return localeFromAcceptLanguage(headerList.get('accept-language')) ?? DEFAULT_LOCALE;
}

/** `t(key, vars)` for server components. */
export async function getT() {
  return translator(await getLocale());
}
