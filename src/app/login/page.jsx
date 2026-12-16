import Link from 'next/link';
import { redirect } from 'next/navigation';
import AuthForm from '@/components/AuthForm';
import PublicHeader from '@/components/landing/PublicHeader';
import { getCurrentUser } from '@/lib/auth';
import { entryRole, homePathFor } from '@/lib/roles';
import { getT } from '@/lib/i18n/server';

// One sign-in form for everyone: the account already knows its role, so ?as=
// only changes the wording. The admin signs in here too.
export default async function LoginPage({ searchParams }) {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user.role));

  const { as } = await searchParams;
  const role = entryRole(as);
  const t = await getT();

  return (
    <div className="flow-auth-page">
      <PublicHeader />
      <main className="container py-5">
        <div className="row justify-content-center">
          <div className="col-12 col-md-7 col-lg-5">
            <AuthForm mode="login" title={role ? t(`roles.${role.id}.signIn`) : undefined} />
            {role?.note && (
              <p className="flow-role-note mt-3">
                <i className="fa-solid fa-envelope-open-text me-2" aria-hidden="true"></i>
                {t(`roles.${role.id}.note`)}
              </p>
            )}
            {role?.id !== 'student' && (
              <p className="text-center text-secondary mt-3">
                {t('auth.noAccount')} <Link href="/register">{t('auth.createOne')}</Link>
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
