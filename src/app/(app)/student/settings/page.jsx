import ProfileForm from '@/components/ProfileForm';
import { getCurrentUser } from '@/lib/auth';

// The same profile page teachers use, under the Student Cabinet menu.
export default async function StudentSettingsPage() {
  const user = await getCurrentUser();
  return <ProfileForm initialUser={user} variant="settings" />;
}
