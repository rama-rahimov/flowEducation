import { defaultT } from '@/lib/i18n/messages';
import { intlLocale } from '@/lib/i18n/config';

function formatDate(value, t) {
  return new Date(value).toLocaleDateString(intlLocale(t.locale), { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Human label of the teacher's plan from `user.plan` (/auth/me):
 * { status: 'trial' | 'active' | 'past_due' | 'canceled', trialEndsAt }.
 */
export function planLabel(user, t = defaultT) {
  if (Number(user?.role) !== 2) return t('plan.standard');

  const plan = user?.plan;
  if (!plan) return t('plan.none');

  if (plan.status === 'trial') {
    if (!plan.trialEndsAt) return t('plan.trial');
    const ended = new Date(plan.trialEndsAt).getTime() < Date.now();
    return ended
      ? t('plan.trialEnded', { date: formatDate(plan.trialEndsAt, t) })
      : t('plan.trialEnds', { date: formatDate(plan.trialEndsAt, t) });
  }
  if (plan.status === 'active') return t('plan.active');
  if (plan.status === 'past_due') return t('plan.pastDue');
  if (plan.status === 'canceled') return t('plan.canceled');
  return t('plan.none');
}
