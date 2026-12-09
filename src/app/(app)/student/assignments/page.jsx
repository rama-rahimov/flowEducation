import StudentAssignments from '@/components/student/StudentAssignments';
import { getCurrentUser } from '@/lib/auth';

export default async function StudentAssignmentsPage() {
  const user = await getCurrentUser();
  return <StudentAssignments user={user} />;
}
