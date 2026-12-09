import MaterialsTabs from '@/components/MaterialsTabs';

export default function TeacherMaterialsPage() {
  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">Materials</h1>
          <span className="text-secondary small">Your files, catalog and boards</span>
        </div>
      </div>

      <MaterialsTabs />
    </div>
  );
}
