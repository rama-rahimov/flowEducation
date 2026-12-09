import ScheduleView from '@/components/ScheduleView';
import { getCurrentUser } from '@/lib/auth';

export default async function TeacherSchedulePage() {
  const user = await getCurrentUser();
  return <ScheduleView user={user} />;
}
