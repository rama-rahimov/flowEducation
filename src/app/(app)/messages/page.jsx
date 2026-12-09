import ChatView from '@/components/ChatView';

export default function MessagesPage() {
  return (
    <div>
      <h1 className="h3 mb-4">Messages</h1>
      {/* Private chats only: class chats live in each class, the admin is reached through Support Chat. */}
      <ChatView />
    </div>
  );
}
