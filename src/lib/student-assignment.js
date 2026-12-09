// Same rules as the API (learning.service.ts assignmentState), for instant updates on the page.
export function assignmentState(assignment, attempt, now = new Date()) {
  if (attempt?.status === 'reviewed') return 'reviewed';
  if (attempt?.status === 'submitted') return 'submitted';
  if (assignment?.dueAt && new Date(assignment.dueAt) < now) return 'overdue';
  if (attempt && (attempt.progress > 0 || Object.keys(attempt.answers ?? {}).length > 0)) return 'in_progress';
  return 'not_started';
}
