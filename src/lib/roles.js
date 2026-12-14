/*
 * Roles as stored in users.role, and where each one lands after signing in.
 * ENTRY_ROLES are the roles a visitor picks on the home page; the admin is not
 * listed on purpose and signs in through the same form.
 */

export const ROLE = { STUDENT: 1, TEACHER: 2, ADMIN: 3 };

export function homePathFor(role) {
  const value = Number(role);
  if (value === ROLE.TEACHER) return '/teacher/dashboard';
  if (value === ROLE.ADMIN) return '/admin/catalog';
  return '/student/dashboard';
}

export const ENTRY_ROLES = [
  {
    id: 'teacher',
    role: ROLE.TEACHER,
    icon: 'fa-chalkboard-user',
    title: "I'm a teacher",
    text: 'Run classes, build lessons, plan your schedule and check homework.',
    signInTitle: 'Sign in as a teacher',
    canRegister: true,
  },
  {
    id: 'student',
    role: ROLE.STUDENT,
    icon: 'fa-user-graduate',
    title: "I'm a student",
    text: 'Take lessons, learn words, do homework and talk to your teacher.',
    signInTitle: 'Sign in as a student',
    canRegister: false,
    note: 'Your teacher creates your account. Open the activation link from the invitation email and choose your password.',
  },
];

export function entryRole(id) {
  return ENTRY_ROLES.find((item) => item.id === id) ?? null;
}
