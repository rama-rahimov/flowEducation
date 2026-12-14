import Link from 'next/link';
import { redirect } from 'next/navigation';
import AuthForm from '@/components/AuthForm';
import PublicHeader from '@/components/landing/PublicHeader';
import { getCurrentUser } from '@/lib/auth';
import { homePathFor } from '@/lib/roles';

// Only teachers sign up themselves; students get their account from their teacher.
export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user.role));

  return (
    <div className="flow-auth-page">
      <PublicHeader />
      <main className="container py-5">
        <div className="row justify-content-center">
          <div className="col-12 col-md-7 col-lg-5">
            <AuthForm mode="register" />
            <p className="flow-role-note mt-3">
              <i className="fa-solid fa-user-graduate me-2" aria-hidden="true"></i>
              Are you a student? Your teacher creates your account and sends the password by email.{' '}
              <Link href="/login?as=student">Sign in as a student</Link>
            </p>
            <p className="text-center text-secondary mt-3">
              Already have an account? <Link href="/login?as=teacher">Sign in</Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
