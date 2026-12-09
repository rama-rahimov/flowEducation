import BoardEditor from '@/components/BoardEditor';

export default async function BoardPage({ params }) {
  const { boardId } = await params;

  return <BoardEditor boardId={boardId} />;
}
