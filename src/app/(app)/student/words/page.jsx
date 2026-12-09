import StudentWords from '@/components/student/StudentWords';
import { getCurrentUser } from '@/lib/auth';

export default async function StudentWordsPage() {
  const user = await getCurrentUser();
  return <StudentWords user={user} />;
}
