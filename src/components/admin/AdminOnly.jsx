import Link from 'next/link';

export default function AdminOnly() {
  return (
    <div className="flow-card p-4">
      <h1 className="h4">Administrators only</h1>
      <p className="text-secondary">You do not have access to the Admin Panel.</p>
      <Link href="/" className="btn btn-outline-primary btn-sm">Go to the home page</Link>
    </div>
  );
}
