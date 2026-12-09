import HomeworkReview from '@/components/teacher/HomeworkReview';

export default async function HomeworkReviewPage({ params }) {
  const { assignmentId, attemptId } = await params;
  return <HomeworkReview assignmentId={assignmentId} attemptId={attemptId} />;
}
