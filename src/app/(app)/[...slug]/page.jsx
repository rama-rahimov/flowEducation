import { getT } from '@/lib/i18n/server';

export default async function PlaceholderPage({ params }) {
  const { slug } = await params;
  const t = await getT();
  const title = slug.join(' / ');

  return (
    <div>
      <h1 className="h3 mb-4">{title}</h1>
      <div className="flow-card p-5 text-center text-secondary">
        {t('admin.comingSoon')}
      </div>
    </div>
  );
}
