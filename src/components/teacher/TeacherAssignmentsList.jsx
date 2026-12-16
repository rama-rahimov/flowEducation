'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { EmptyState, LoadingBlock, PageHeader, ProgressBar } from '@/components/student/StudentUi';
import { apiRequest } from '@/lib/client-api';
import { formatDue } from '@/lib/homework';
import { useI18n } from '@/components/I18nProvider';

/** Small numbers of one assignment, as in Homework Progress. */
export function HomeworkCounts({ stats }) {
  const { t } = useI18n();
  const done = (stats?.submitted ?? 0) + (stats?.reviewed ?? 0);
  return (
    <div className="flow-hw-counts">
      <span title={t('hw.submittedOrReviewed')}><i className="fa-solid fa-paper-plane me-1" aria-hidden="true"></i>{done}/{stats?.total ?? 0}</span>
      {stats?.needsReview > 0 && (
        <span className="text-warning-emphasis" title={t('hw.waitingReview')}>
          <i className="fa-solid fa-pen-to-square me-1" aria-hidden="true"></i>{t('hw.nToReview', { n: stats.needsReview })}
        </span>
      )}
      {stats?.overdue > 0 && (
        <span className="text-danger" title={t('hw.deadlinePassed')}><i className="fa-solid fa-triangle-exclamation me-1" aria-hidden="true"></i>{t('hw.nOverdue', { n: stats.overdue })}</span>
      )}
    </div>
  );
}

/** One assignment as a row (Assignments page and the class tab). */
export function HomeworkRow({ item, showClass = true }) {
  const { t } = useI18n();
  const done = (item.stats?.submitted ?? 0) + (item.stats?.reviewed ?? 0);
  const share = item.stats?.total ? Math.round((done / item.stats.total) * 100) : 0;
  return (
    <Link href={`/teacher/assignments/${item.id}`} className="flow-hw-row text-decoration-none">
      <span className="flow-st-row-icon primary"><i className="fa-solid fa-house-laptop" aria-hidden="true"></i></span>
      <span className="flow-st-row-main">
        <span className="flow-st-row-title">{item.title}</span>
        <span className="flow-st-row-meta">
          {showClass && <>{item.className}{item.audience === 'students' ? ` · ${t('hw.chosenStudentsLower')}` : ''} · </>}
          {item.sectionTitle ? `${item.sectionTitle} · ` : ''}
          {item.dueAt ? t('hw.due', { date: formatDue(item.dueAt, t) }) : t('hw.noDeadline')}
        </span>
      </span>
      <span className="flow-hw-row-progress">
        <ProgressBar value={share} size="sm" tone={share === 100 ? 'success' : 'primary'} label={t('hw.state.submitted')} />
        <HomeworkCounts stats={item.stats} />
      </span>
      <i className="fa-solid fa-chevron-right text-secondary" aria-hidden="true"></i>
    </Link>
  );
}

const FILTERS = [
  { id: 'open', label: 'hw.filter.open' },
  { id: 'review', label: 'hw.toReview' },
  { id: 'done', label: 'common.done' },
  { id: 'all', label: 'common.all' },
];

function matches(item, filter) {
  const s = item.stats ?? {};
  if (filter === 'review') return s.needsReview > 0;
  if (filter === 'done') return s.total > 0 && s.reviewed === s.total;
  if (filter === 'open') return !(s.total > 0 && s.reviewed === s.total);
  return true;
}

/** Teacher: every homework given to classes, with how far students are. */
export default function TeacherAssignmentsList() {
  const { t } = useI18n();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('open');
  const [classId, setClassId] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    apiRequest('/api/assignments')
      .then((list) => setItems(Array.isArray(list) ? list : []))
      .catch((loadError) => setError(loadError.message));
  }, []);

  const classes = useMemo(() => {
    const map = new Map();
    (items ?? []).forEach((item) => map.set(item.classId, item.className));
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [items]);

  const scoped = (items ?? []).filter((item) => {
    if (classId && item.classId !== classId) return false;
    const text = query.trim().toLowerCase();
    if (!text) return true;
    return [item.title, item.sectionTitle, item.material?.title, item.className].some((value) => String(value ?? '').toLowerCase().includes(text));
  });
  const visible = scoped.filter((item) => matches(item, filter));

  return (
    <div>
      <PageHeader
        title={t('nav.assignments')}
        subtitle={t('hw.listSubtitle')}
        actions={(
          <Link href="/teacher/materials" className="btn btn-outline-primary">
            <i className="fa-solid fa-folder-open me-2" aria-hidden="true"></i>{t('nav.materials')}
          </Link>
        )}
      />
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!items && !error && <LoadingBlock />}

      {items && items.length === 0 && (
        <EmptyState
          icon="fa-house-laptop"
          title={t('hw.noneTitle')}
          action={<Link href="/teacher/materials" className="btn btn-primary btn-sm">{t('hw.openMaterials')}</Link>}
        >
          {t('hw.noneText')}
        </EmptyState>
      )}

      {items && items.length > 0 && (
        <>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
            <div className="flow-mb-chips" role="tablist" aria-label={t('hw.filterAssignments')}>
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === item.id}
                  className={`flow-mb-chip ${filter === item.id ? 'active' : ''}`}
                  onClick={() => setFilter(item.id)}
                >
                  {t(item.label)} · {scoped.filter((entry) => matches(entry, item.id)).length}
                </button>
              ))}
            </div>
            <div className="d-flex gap-2 ms-md-auto flow-st-filters">
              <select className="form-select form-select-sm" value={classId} onChange={(event) => setClassId(event.target.value)} aria-label={t('st.class')}>
                <option value="">{t('st.allClasses')}</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <input
                type="search"
                className="form-control form-control-sm flow-st-search"
                placeholder={t('common.search')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t('hw.searchAssignments')}
              />
            </div>
          </div>
          {visible.length === 0 ? (
            <div className="flow-card p-4 text-secondary small">{t('hw.nothingHere')}</div>
          ) : (
            <div className="flow-card p-2 d-flex flex-column gap-1">
              {visible.map((item) => <HomeworkRow key={item.id} item={item} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
