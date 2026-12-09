import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';

// Students have no access to teacher pages; they are sent to their own cabinet.
export default async function TeacherLayout({ children }) {
  const user = await getCurrentUser();
  if (user && Number(user.role) === 1) redirect('/student/dashboard');
  return children;
}
