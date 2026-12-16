import Link from 'next/link';
import TeacherClassesView from '@/components/TeacherClassesView';
import { getT } from '@/lib/i18n/server';

export default async function TeacherClassesPage({ searchParams }) {
  const t = await getT();
  const { class: classId } = await searchParams;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">{t('nav.classes')}</h1>
          <span className="text-secondary small">{t('tch.classesSub')}</span>
        </div>
        <Link href="/teacher/create-class" className="btn btn-primary btn-sm">
          <i className="fa-solid fa-plus me-1" aria-hidden="true"></i>
          {t('tch.createClass')}
        </Link>
      </div>
      <TeacherClassesView initialClassId={Array.isArray(classId) ? classId[0] : classId} />
    </div>
  );
}
