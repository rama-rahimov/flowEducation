import TeacherDashboard from '@/components/teacher/TeacherDashboard';
import { getCurrentUser } from '@/lib/auth';

export default async function TeacherDashboardPage() {
  const user = await getCurrentUser();
  return <TeacherDashboard user={user} />;
}
