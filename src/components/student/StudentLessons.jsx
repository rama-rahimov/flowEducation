'use client';

import { useEffect, useMemo, useState } from 'react';
import LessonCard from '@/components/student/LessonCard';
import { EmptyState, LoadingBlock, PageHeader } from '@/components/student/StudentUi';
import { lessonState, studentApi } from '@/lib/student';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'not_started', label: 'Not started' },
  { id: 'completed', label: 'Completed' },
];

export default function StudentLessons() {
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
        title="My Lessons"
        subtitle={items ? `${counts.all} material${counts.all === 1 ? '' : 's'} from your classes · ${counts.completed} completed` : undefined}
      />

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!items && !error && <LoadingBlock />}

      {items && items.length > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <div className="flow-mb-chips" role="tablist" aria-label="Filter lessons">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className={`flow-mb-chip ${filter === item.id ? 'active' : ''}`}
                onClick={() => setFilter(item.id)}
              >
                {item.label} · {counts[item.id]}
              </button>
            ))}
          </div>
          <div className="d-flex gap-2 ms-md-auto flow-st-filters">
            {classes.length > 1 && (
              <select className="form-select form-select-sm" value={classId} onChange={(event) => setClassId(event.target.value)} aria-label="Class">
                <option value="">All classes</option>
                {classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            )}
            <input
              className="form-control form-control-sm"
              placeholder="Search lessons"
              aria-label="Search lessons"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
      )}

      {items && !items.length && (
        <EmptyState icon="fa-graduation-cap" title="No lessons yet">
          Lessons and materials your teacher adds to your classes will appear here.
        </EmptyState>
      )}

      {items && items.length > 0 && !visible.length && (
        <div className="text-secondary small py-3">Nothing matches this filter.</div>
      )}

      {visible.length > 0 && (
        <div className="row g-3 flow-material-grid">
          {visible.map((item) => <div className="col" key={item.id}><LessonCard item={item} /></div>)}
        </div>
      )}
    </div>
  );
}
