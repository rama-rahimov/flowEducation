import AdminCatalogView from '@/components/admin/AdminCatalogView';
import AdminOnly from '@/components/admin/AdminOnly';
import { getCurrentUser } from '@/lib/auth';

export default async function AdminCatalogPage() {
  const user = await getCurrentUser();
  // The API checks the admin role on every request; this only avoids showing the page to others.
  if (user?.role !== 3) return <AdminOnly />;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <span className="flow-badge-soft d-inline-block mb-2">Admin Panel</span>
          <h1 className="h3 mb-1">Catalog materials</h1>
          <span className="text-secondary small">Published materials appear in every teacher’s catalog.</span>
        </div>
      </div>
      <AdminCatalogView />
    </div>
  );
}
