import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { ROLE, homePathFor } from '@/lib/roles';

// The Admin Panel is for admins only; everyone else goes to their own cabinet.
// The API checks the admin role again on every request.
export default async function AdminLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (Number(user.role) !== ROLE.ADMIN) redirect(homePathFor(user.role));
  return children;
}
