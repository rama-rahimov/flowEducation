import LessonBuilder from '@/components/LessonBuilder';
import { getCurrentUser } from '@/lib/auth';

export default async function LessonBuilderPage({ params, searchParams }) {
  const { lessonId } = await params;
  const { mode } = (await searchParams) ?? {};
  const user = await getCurrentUser();

  return <LessonBuilder materialId={lessonId} user={user} initialMode={mode === 'edit' ? 'edit' : 'preview'} />;
}
