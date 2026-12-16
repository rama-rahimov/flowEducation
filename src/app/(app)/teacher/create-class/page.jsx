import CreateClassForm from '@/components/CreateClassForm';
import { getT } from '@/lib/i18n/server';

export default async function TeacherCreateClassPage() {
  const t = await getT();
  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">{t('tch.createClass')}</h1>
          <span className="text-secondary small">{t('tch.createClassSub')}</span>
        </div>
      </div>

      <CreateClassForm />
    </div>
  );
}
