import StudentDashboard from '@/components/student/StudentDashboard';
import { getCurrentUser } from '@/lib/auth';

export default async function StudentDashboardPage() {
  const user = await getCurrentUser();
  return <StudentDashboard user={user} />;
}
