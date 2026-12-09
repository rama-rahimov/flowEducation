import Sidebar from '@/components/Sidebar';
import Topbar from '@/components/Topbar';
import SupportChatWidget from '@/components/SupportChatWidget';
import { getCurrentUser } from '@/lib/auth';

export default async function AppLayout({ children }) {
  const user = await getCurrentUser();

  return (
    <div className="flow-app-shell">
      <Topbar user={user} />
      <div className="flow-app-body">
        <Sidebar user={user} />
        <main className="flow-main">{children}</main>
      </div>
      <SupportChatWidget user={user} />
    </div>
  );
}
