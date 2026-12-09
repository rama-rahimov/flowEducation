import { Suspense } from 'react';
import StudentClassDetail from '@/components/student/StudentClassDetail';
import { getCurrentUser } from '@/lib/auth';

export default async function StudentClassPage({ params }) {
  const { classId } = await params;
  const user = await getCurrentUser();
  return (
    <Suspense>
      <StudentClassDetail classId={classId} user={user} />
    </Suspense>
  );
}
