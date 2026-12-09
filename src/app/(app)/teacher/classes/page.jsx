import Link from 'next/link';
import TeacherClassesView from '@/components/TeacherClassesView';

export default async function TeacherClassesPage({ searchParams }) {
  const { class: classId } = await searchParams;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">Classes</h1>
          <span className="text-secondary small">Choose a class to call it or write to its students</span>
        </div>
        <Link href="/teacher/create-class" className="btn btn-primary btn-sm">
          <i className="fa-solid fa-plus me-1" aria-hidden="true"></i>
          Create class
        </Link>
      </div>
      <TeacherClassesView initialClassId={Array.isArray(classId) ? classId[0] : classId} />
    </div>
  );
}
