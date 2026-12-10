function formatDate(value) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Human label of the teacher's plan from `user.plan` (/auth/me):
 * { status: 'trial' | 'active' | 'past_due' | 'canceled', trialEndsAt }.
 */
export function planLabel(user) {
  if (Number(user?.role) !== 2) return 'Standard access';

  const plan = user?.plan;
  if (!plan) return 'No plan yet';

  if (plan.status === 'trial') {
    if (!plan.trialEndsAt) return 'Trial';
    const ended = new Date(plan.trialEndsAt).getTime() < Date.now();
    return ended
      ? `Trial ended ${formatDate(plan.trialEndsAt)}`
      : `Trial · ends ${formatDate(plan.trialEndsAt)}`;
  }
  if (plan.status === 'active') return 'Active subscription';
  if (plan.status === 'past_due') return 'Payment overdue';
  if (plan.status === 'canceled') return 'Subscription canceled';
  return 'No plan yet';
}
