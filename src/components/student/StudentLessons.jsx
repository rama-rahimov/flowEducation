'use client';

import { useEffect, useMemo, useState } from 'react';
import LessonCard from '@/components/student/LessonCard';
import { EmptyState, LoadingBlock, PageHeader } from '@/components/student/StudentUi';
import { lessonState, studentApi } from '@/lib/student';
import { useI18n } from '@/components/I18nProvider';

const FILTERS = [
  { id: 'all', label: 'common.all' },
  { id: 'in_progress', label: 'st.lesson.inProgress' },
  { id: 'not_started', label: 'st.lesson.notStarted' },
  { id: 'completed', label: 'st.lesson.completed' },
];

export default function StudentLessons() {
  const { t } = useI18n();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [classId, setClassId] = useState('');

  useEffect(() => {
    studentApi.lessons().then(setItems).catch((loadError) => setError(loadError.message));
  }, []);

  const classes = useMemo(() => {
    const map = new Map();
    for (const item of items ?? []) for (const cls of item.classes ?? []) map.set(cls.id, cls.name);
    return [...map.entries()];
  }, [items]);

  const counts = useMemo(() => {
    const result = { all: items?.length ?? 0, in_progress: 0, not_started: 0, completed: 0 };
    for (const item of items ?? []) result[lessonState(item.attempt)] += 1;
    return result;
  }, [items]);

  const visible = (items ?? []).filter((item) => {
    if (filter !== 'all' && lessonState(item.attempt) !== filter) return false;
    if (classId && !(item.classes ?? []).some((cls) => cls.id === classId)) return false;
    return `${item.title} ${item.description ?? ''}`.toLowerCase().includes(query.trim().toLowerCase());
  });

  // Unfinished lessons first, then new ones, then completed.
  const order = { in_progress: 0, not_started: 1, completed: 2 };
  visible.sort((a, b) => order[lessonState(a.attempt)] - order[lessonState(b.attempt)]);

  return (
    <div className="flow-st-page">
      <PageHeader
        title={t('nav.myLessons')}
        subtitle={items ? t('st.lessonsSubtitle', { count: counts.all, done: counts.completed }) : undefined}
      />

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!items && !error && <LoadingBlock />}

      {items && items.length > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <div className="flow-mb-chips" role="tablist" aria-label={t('st.filterLessons')}>
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className={`flow-mb-chip ${filter === item.id ? 'active' : ''}`}
                onClick={() => setFilter(item.id)}
              >
                {t(item.label)} · {counts[item.id]}
              </button>
            ))}
          </div>
          <div className="d-flex gap-2 ms-md-auto flow-st-filters">
            {classes.length > 1 && (
              <select className="form-select form-select-sm" value={classId} onChange={(event) => setClassId(event.target.value)} aria-label={t('st.class')}>
                <option value="">{t('st.allClasses')}</option>
                {classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            )}
            <input
              className="form-control form-control-sm"
              placeholder={t('st.searchLessons')}
              aria-label={t('st.searchLessons')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
      )}

      {items && !items.length && (
        <EmptyState icon="fa-graduation-cap" title={t('st.noLessons')}>
          {t('st.noLessonsText')}
        </EmptyState>
      )}

      {items && items.length > 0 && !visible.length && (
        <div className="text-secondary small py-3">{t('st.noFilterMatch')}</div>
      )}

      {visible.length > 0 && (
        <div className="row g-3 flow-material-grid">
          {visible.map((item) => <div className="col" key={item.id}><LessonCard item={item} /></div>)}
        </div>
      )}
    </div>
  );
}
