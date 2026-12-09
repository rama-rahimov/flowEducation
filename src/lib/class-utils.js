export function lessonTypeLabel(item) {
  const value = item?.lessonType;

  if (value === 'individual') return 'Individual';
  if (value === 'group') return 'Group';
  if (value === 'marathons') return 'Marathons';

  const raw = String(item?.type ?? '');
  const lowered = raw.toLowerCase();

  if (lowered.includes('private') || lowered.includes('individual')) return 'Individual';
  if (lowered.includes('marathon')) return 'Marathons';
  if (lowered.includes('group')) return 'Group';

  return raw;
}
