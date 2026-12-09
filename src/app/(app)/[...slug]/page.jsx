export default async function PlaceholderPage({ params }) {
  const { slug } = await params;
  const title = slug.join(' / ');

  return (
    <div>
      <h1 className="h3 mb-4">{title}</h1>
      <div className="flow-card p-5 text-center text-secondary">
        This section is coming soon. The structure is already prepared.
      </div>
    </div>
  );
}
