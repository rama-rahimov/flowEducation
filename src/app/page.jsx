import { redirect } from 'next/navigation';
import LandingPage from '@/components/landing/LandingPage';
import { getCurrentUser } from '@/lib/auth';
import { homePathFor } from '@/lib/roles';

// The public home page. Signed-in users go straight to their cabinet.
export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user.role));
  return <LandingPage />;
}
