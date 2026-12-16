import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('pricing.title') };
}

export default async function PricingPage() {
  const t = await getT();
  return (
    <div className="flow-card p-4 p-md-5">
      <h1 className="h3 mb-2">{t('pricing.title')}</h1>
      <p className="text-secondary mb-0">
        {t('pricing.soon')}
      </p>
    </div>
  );
}
