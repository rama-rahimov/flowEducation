import ChatView from '@/components/ChatView';
import { getT } from '@/lib/i18n/server';

export default async function MessagesPage() {
  const t = await getT();
  return (
    <div>
      <h1 className="h3 mb-4">{t('nav.messages')}</h1>
      {/* Private chats only: class chats live in each class, the admin is reached through Support Chat. */}
      <ChatView />
    </div>
  );
}
