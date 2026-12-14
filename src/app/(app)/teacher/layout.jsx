import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { ROLE, homePathFor } from '@/lib/roles';

// Teacher pages need a signed-in teacher (or admin); students go to their own cabinet.
// The API checks the role again on every request.
export default async function TeacherLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?as=teacher');
  if (Number(user.role) === ROLE.STUDENT) redirect(homePathFor(user.role));
  return children;
}
