import AdminOnly from '@/components/admin/AdminOnly';
import { getCurrentUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';

// Placeholder for Admin Panel sections that are not built yet. Only admins (role 3) see it.
// `section` picks the title and description: admin.<section>.title / .text.
export default async function AdminSectionPage({ section }) {
  const user = await getCurrentUser();
  if (user?.role !== 3) return <AdminOnly />;
  const t = await getT();

  return (
    <div>
      <div className="mb-4">
        <span className="flow-badge-soft d-inline-block mb-2">{t('admin.panel')}</span>
        <h1 className="h3 mb-1">{t(`admin.${section}.title`)}</h1>
        <span className="text-secondary small">{t(`admin.${section}.text`)}</span>
      </div>
      <div className="flow-card p-5 text-center text-secondary">
        {t('admin.comingSoon')}
      </div>
    </div>
  );
}
