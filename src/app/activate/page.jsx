import ActivateAccountForm from '@/components/ActivateAccountForm';
import PublicHeader from '@/components/landing/PublicHeader';
import { getT } from '@/lib/i18n/server';

// The token is in the URL: never send it to other sites as a Referer.
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t('act.title')} · FlowEdu`, referrer: 'no-referrer' };
}

// Opened from the invitation email: /activate?token=... Without a token the page
// offers to email a new link.
export default async function ActivatePage({ searchParams }) {
  const { token } = await searchParams;

  return (
    <div className="flow-auth-page">
      <PublicHeader />
      <main className="container py-5">
        <div className="row justify-content-center">
          <div className="col-12 col-md-7 col-lg-5">
            <ActivateAccountForm token={typeof token === 'string' ? token : ''} />
          </div>
        </div>
      </main>
    </div>
  );
}
