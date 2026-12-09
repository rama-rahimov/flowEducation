import Link from 'next/link';
import AuthForm from '@/components/AuthForm';

export default function LoginPage() {
  return (
    <main className="container py-5">
      <div className="row justify-content-center">
        <div className="col-12 col-md-6 col-lg-5">
          <AuthForm mode="login" />
          <p className="text-center text-secondary mt-3">
            No account? <Link href="/register">Create one</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
