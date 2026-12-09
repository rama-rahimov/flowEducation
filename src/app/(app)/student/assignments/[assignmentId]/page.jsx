import StudentAssignmentPage from '@/components/student/StudentAssignmentPage';
import { getCurrentUser } from '@/lib/auth';

export default async function StudentAssignmentRoute({ params }) {
  const { assignmentId } = await params;
  const user = await getCurrentUser();
  return <StudentAssignmentPage assignmentId={assignmentId} user={user} />;
}
