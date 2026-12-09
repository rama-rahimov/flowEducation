import CatalogMaterialView from '@/components/materials/CatalogMaterialView';
import { getCurrentUser } from '@/lib/auth';

export default async function CatalogMaterialPage({ params }) {
  const { catalogId } = await params;
  const user = await getCurrentUser();

  return <CatalogMaterialView catalogId={catalogId} user={user} />;
}
