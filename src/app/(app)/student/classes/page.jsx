import StudentClasses from '@/components/student/StudentClasses';
import { getCurrentUser } from '@/lib/auth';

export default async function StudentClassesPage() {
  const user = await getCurrentUser();
  return <StudentClasses user={user} />;
}
