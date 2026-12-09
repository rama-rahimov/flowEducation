import LessonBuilder from '@/components/LessonBuilder';
import AdminOnly from '@/components/admin/AdminOnly';
import { getCurrentUser } from '@/lib/auth';

export default async function AdminCatalogMaterialPage({ params, searchParams }) {
  const { materialId } = await params;
  const { mode } = (await searchParams) ?? {};
  const user = await getCurrentUser();
  if (user?.role !== 3) return <AdminOnly />;

  return <LessonBuilder materialId={materialId} user={user} initialMode={mode === 'edit' ? 'edit' : 'preview'} />;
}
