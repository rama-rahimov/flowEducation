import az from './messages/az';
import en from './messages/en';
import ru from './messages/ru';
import student from './messages/student';
import teacher from './messages/teacher';
import schedule from './messages/schedule';
import materials from './messages/materials';
import common from './messages/common';

// Area modules keep the three languages side by side: { key: [en, ru, az] }.
const AREAS = [common, student, teacher, schedule, materials];
const INDEX = { en: 0, ru: 1, az: 2 };

const MESSAGES = { az: { ...az }, en: { ...en }, ru: { ...ru } };
for (const area of AREAS) {
  for (const [key, values] of Object.entries(area)) {
    for (const [locale, index] of Object.entries(INDEX)) {
      if (values[index] != null) MESSAGES[locale][key] = values[index];
    }
  }
}

/**
 * `t('nav.dashboard')`, `t('chat.unread', { count: 3 })`. A missing key falls
 * back to English, then to the key itself, so an untranslated string is
 * visible instead of breaking the page. `{count}` with `plural` picks a form:
 * t('x', { count }) looks up `x.one` / `x.few` / `x.many` / `x.other`.
 */
export function translator(locale) {
  const table = MESSAGES[locale] ?? MESSAGES.en;
  const rules = new Intl.PluralRules(locale === 'az' ? 'az' : locale);
  function t(key, vars) {
    let text;
    if (vars && typeof vars.count === 'number') {
      const form = rules.select(vars.count);
      text = table[`${key}.${form}`] ?? table[`${key}.other`] ?? MESSAGES.en[`${key}.${form}`] ?? MESSAGES.en[`${key}.other`];
    }
    text = text ?? table[key] ?? MESSAGES.en[key] ?? key;
    if (vars) {
      text = text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] ?? match));
    }
    return text;
  }
  t.locale = MESSAGES[locale] ? locale : 'en';
  return t;
}

/** English translator, the default for helpers called without one. */
export const defaultT = translator('en');
