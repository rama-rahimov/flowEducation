import HomeworkProgress from '@/components/teacher/HomeworkProgress';

export default async function HomeworkProgressPage({ params }) {
  const { assignmentId } = await params;
  return <HomeworkProgress assignmentId={assignmentId} />;
}
