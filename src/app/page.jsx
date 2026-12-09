import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="container py-5">
      <section className="flow-card p-5 text-center">
        <span className="flow-badge-soft d-inline-block mb-3">FlowEdu</span>
        <h1 className="display-5 fw-bold mb-3">Language lessons with great teachers</h1>
        <p className="text-secondary mb-4 fs-5">
          Classes, private lessons, vocabulary and materials in one place.
        </p>
        <div className="d-flex justify-content-center gap-2">
          <Link href="/register" className="btn btn-primary btn-lg">
            Get started
          </Link>
          <Link href="/login" className="btn btn-outline-primary btn-lg">
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
