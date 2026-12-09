import AdminOnly from '@/components/admin/AdminOnly';
import { getCurrentUser } from '@/lib/auth';

// Placeholder for Admin Panel sections that are not built yet. Only admins (role 3) see it.
export default async function AdminSectionPage({ title, description }) {
  const user = await getCurrentUser();
  if (user?.role !== 3) return <AdminOnly />;

  return (
    <div>
      <div className="mb-4">
        <span className="flow-badge-soft d-inline-block mb-2">Admin Panel</span>
        <h1 className="h3 mb-1">{title}</h1>
        {description ? <span className="text-secondary small">{description}</span> : null}
      </div>
      <div className="flow-card p-5 text-center text-secondary">
        This section is coming soon. The structure is already prepared.
      </div>
    </div>
  );
}
