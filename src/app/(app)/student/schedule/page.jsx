import StudentSchedule from '@/components/student/StudentSchedule';
import { getCurrentUser } from '@/lib/auth';

export default async function StudentSchedulePage() {
  const user = await getCurrentUser();
  return <StudentSchedule user={user} />;
}
