import CreateClassForm from '@/components/CreateClassForm';

export default function TeacherCreateClassPage() {
  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">Create class</h1>
          <span className="text-secondary small">Set up a class for your students</span>
        </div>
      </div>

      <CreateClassForm />
    </div>
  );
}
