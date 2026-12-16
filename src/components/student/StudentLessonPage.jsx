'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import StudentLessonRunner from '@/components/student/StudentLessonRunner';
import { LoadingBlock } from '@/components/student/StudentUi';
import { studentApi, userTimeZone } from '@/lib/student';
import { useI18n } from '@/components/I18nProvider';

export default function StudentLessonPage({ materialId, user }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    studentApi.lesson(materialId).then(setData).catch((loadError) => setError(loadError.message));
  }, [materialId]);

  return (
    <div className="flow-st-page">
      <Link href="/student/lessons" className="btn btn-link btn-sm p-0 mb-3 text-decoration-none">
        <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>{t('nav.myLessons')}
      </Link>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!data && !error && <LoadingBlock label={t('st.openingLesson')} />}
      {data && (
        <>
          {data.material.kind !== 'lesson' && <h1 className="h4 mb-3">{data.material.title}</h1>}
          <StudentLessonRunner
            material={data.material}
            initialAttempt={data.attempt}
            mode="lesson"
            timeZone={userTimeZone(user)}
          />
        </>
      )}
    </div>
  );
}
