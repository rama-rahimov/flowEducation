import { defaultT } from '@/lib/i18n/messages';

/** "Individual" / "Group" / "Marathons" in the interface language (pass `t`). */
export function lessonTypeLabel(item, t = defaultT) {
  const value = item?.lessonType;

  if (value === 'individual') return t('class.type.individual');
  if (value === 'group') return t('class.type.group');
  if (value === 'marathons') return t('class.type.marathons');

  const raw = String(item?.type ?? '');
  const lowered = raw.toLowerCase();

  if (lowered.includes('private') || lowered.includes('individual')) return t('class.type.individual');
  if (lowered.includes('marathon')) return t('class.type.marathons');
  if (lowered.includes('group')) return t('class.type.group');

  return raw;
}
