import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';

// The Student Cabinet is for students only. Teachers and admins go to their
// own cabinets; the API checks the role again on every request.
export default async function StudentLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?as=student');
  if (Number(user.role) === 2) redirect('/teacher/dashboard');
  if (Number(user.role) === 3) redirect('/admin/catalog');
  // A centred column with even gutters: the content keeps its width and place
  // when the sidebar opens over it on hover.
  return <div className="flow-st-shell">{children}</div>;
}
