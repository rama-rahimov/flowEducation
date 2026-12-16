import Link from 'next/link';
import { getT } from '@/lib/i18n/server';

export default async function AdminOnly() {
  const t = await getT();
  return (
    <div className="flow-card p-4">
      <h1 className="h4">{t('admin.onlyTitle')}</h1>
      <p className="text-secondary">{t('admin.onlyText')}</p>
      <Link href="/" className="btn btn-outline-primary btn-sm">{t('admin.goHome')}</Link>
    </div>
  );
}
