import Link from 'next/link';

/** Header of the public pages (home, sign in, registration). */
export default function PublicHeader({ links = false }) {
  return (
    <header className="flow-public-header">
      <div className="container d-flex align-items-center justify-content-between gap-3">
        <Link href="/" className="flow-logo text-decoration-none">FlowEdu</Link>
        {links && (
          <nav className="flow-public-nav d-none d-md-flex" aria-label="Sections">
            <a href="#teachers">For teachers</a>
            <a href="#students">For students</a>
            <a href="#how">How it works</a>
          </nav>
        )}
        <Link href="/login" className="btn btn-outline-primary btn-sm">Sign in</Link>
      </div>
    </header>
  );
}
