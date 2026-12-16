'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ClassForm from '@/components/ClassForm';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/components/I18nProvider';

export default function CreateClassForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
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
          <h2 className="h5 mb-1">{t('tch.newClass')}</h2>
          <div className="text-secondary small">
            {t('tch.newClassText')}
          </div>
        </div>
        <Link href="/teacher/classes" className="btn btn-sm btn-outline-secondary">
          <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>
          {t('nav.classes')}
        </Link>
      </div>

      {loading && <div className="small text-secondary mb-3">{t('tch.loadingStudents')}</div>}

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
