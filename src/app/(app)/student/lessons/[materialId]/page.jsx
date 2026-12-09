import StudentLessonPage from '@/components/student/StudentLessonPage';
import { getCurrentUser } from '@/lib/auth';

export default async function StudentLessonRoute({ params }) {
  const { materialId } = await params;
  const user = await getCurrentUser();
  return <StudentLessonPage materialId={materialId} user={user} />;
}
