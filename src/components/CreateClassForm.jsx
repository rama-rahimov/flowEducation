'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ClassForm from '@/components/ClassForm';
import { DEMO_CLASSES } from '@/lib/demo-data';
import { apiRequest } from '@/lib/client-api';

const DEMO_STUDENTS = [
  { id: 'demo-student-anna', name: 'Anna Koval', email: 'anna@example.com' },
  { id: 'demo-student-mark', name: 'Mark Turner', email: 'mark@example.com' },
];

export default function CreateClassForm() {
  const router = useRouter();
  const [students, setStudents] = useState(DEMO_STUDENTS);
  const [classes, setClasses] = useState(DEMO_CLASSES);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      const [studentResult, classResult] = await Promise.allSettled([
        apiRequest('/api/classes/students'),
        apiRequest('/api/classes'),
      ]);

      if (!active) return;

      if (studentResult.status === 'fulfilled' && Array.isArray(studentResult.value)) {
        setStudents(studentResult.value);
      }

      if (classResult.status === 'fulfilled' && Array.isArray(classResult.value)) {
        setClasses(classResult.value);
      }

      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flow-card p-4" style={{ maxWidth: '760px' }}>
      <div className="d-flex justify-content-between align-items-start gap-3 mb-3">
        <div>
          <h2 className="h5 mb-1">New class</h2>
          <div className="text-secondary small">
            Give the class a unique name, choose its lesson type and add students.
          </div>
        </div>
        <Link href="/teacher/classes" className="btn btn-sm btn-outline-secondary">
          <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>
          Classes
        </Link>
      </div>

      {loading && <div className="small text-secondary mb-3">Loading students…</div>}

      <ClassForm
        mode="create"
        students={students}
        existingClasses={classes}
        onCancel={() => router.push('/teacher/classes')}
        onSuccess={(created) => {
          const query = created?.id ? `?class=${encodeURIComponent(created.id)}` : '';
          router.push(`/teacher/classes${query}`);
        }}
      />
    </div>
  );
}
