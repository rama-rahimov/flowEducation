import MaterialsTabs from '@/components/MaterialsTabs';
import { getT } from '@/lib/i18n/server';

export default async function TeacherMaterialsPage() {
  const t = await getT();
  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">{t('nav.materials')}</h1>
          <span className="text-secondary small">{t('mat.pageSub')}</span>
        </div>
      </div>

      <MaterialsTabs />
    </div>
  );
}
