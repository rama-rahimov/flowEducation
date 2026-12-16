import { redirect } from 'next/navigation';
import ProfileForm from '@/components/ProfileForm';
import { getCurrentUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';

export default async function ProfilePage() {
  const t = await getT();
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div>
        <h1 className="h3 mb-4">{t('profile.title')}</h1>
        <div className="flow-card p-4 text-secondary">
          {t('profile.signInToSee')}
        </div>
      </div>
    );
  }

  // Students manage their profile in the Student Cabinet settings.
  if (Number(user.role) === 1) redirect('/student/settings');

  return <ProfileForm initialUser={user} />;
}
