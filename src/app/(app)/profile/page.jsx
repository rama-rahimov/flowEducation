import { redirect } from 'next/navigation';
import ProfileForm from '@/components/ProfileForm';
import { getCurrentUser } from '@/lib/auth';

export default async function ProfilePage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div>
        <h1 className="h3 mb-4">Profile</h1>
        <div className="flow-card p-4 text-secondary">
          Sign in to see your profile.
        </div>
      </div>
    );
  }

  // Students manage their profile in the Student Cabinet settings.
  if (Number(user.role) === 1) redirect('/student/settings');

  return <ProfileForm initialUser={user} />;
}
