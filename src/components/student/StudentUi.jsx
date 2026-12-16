'use client';

import Link from 'next/link';
import { assignmentStateMeta, dueLabel, formatDayLabel, formatTime } from '@/lib/student';
import { useI18n } from '@/components/I18nProvider';

/** Small coloured status label. Tones: neutral, info, primary, success, warning, danger. */
export function StatusPill({ tone = 'neutral', icon, children }) {
  return (
    <span className={`flow-st-pill ${tone}`}>
      {icon && <i className={`fa-solid ${icon}`} aria-hidden="true"></i>}
      {children}
    </span>
  );
}

export function ProgressBar({ value = 0, label, tone = 'primary', size = 'md' }) {
  const { t } = useI18n();
  const width = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return (
    <div className={`flow-st-progress ${size}`} role="progressbar" aria-valuenow={width} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? t('common.progress')}>
      <span className={tone} style={{ width: `${width}%` }}></span>
    </div>
  );
}

export function ProgressRing({ value = 0, size = 112, label }) {
  const { t } = useI18n();
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return (
    <div className="flow-st-ring" style={{ '--flow-st-ring': `${pct * 3.6}deg`, width: size, height: size }} role="img" aria-label={`${label ?? t('common.progress')}: ${pct}%`}>
      <div className="flow-st-ring-inner">
        <span className="flow-st-ring-value">{pct}%</span>
        {label && <span className="flow-st-ring-label">{label}</span>}
      </div>
    </div>
  );
}

export function EmptyState({ icon = 'fa-folder-open', title, children, action }) {
  return (
    <div className="flow-empty-materials flow-st-empty">
      <div>
        <i className={`fa-solid ${icon} fa-2x mb-3`} aria-hidden="true"></i>
        {title && <div className="fw-semibold mb-1 text-body">{title}</div>}
        {children && <div className="small">{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div className="flow-min-0">
        <h1 className="h3 mb-1">{title}</h1>
        {subtitle && <div className="text-secondary">{subtitle}</div>}
      </div>
      {actions && <div className="d-flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function LoadingBlock({ label }) {
  const { t } = useI18n();
  return (
    <div className="text-secondary small py-4">
      <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
      {label ?? t('common.loading')}
    </div>
  );
}

export function AssignmentStatus({ state, late }) {
  const { t } = useI18n();
  const meta = assignmentStateMeta(state);
  return (
    <StatusPill tone={meta.tone} icon={meta.icon}>
      {t(meta.label)}{late && (state === 'submitted' || state === 'reviewed') ? ` · ${t('st.late')}` : ''}
    </StatusPill>
  );
}

/** One assignment as a compact row (dashboard, class page). */
export function AssignmentRow({ item, timeZone, showClass = true }) {
  const { t } = useI18n();
  return (
    <Link href={`/student/assignments/${item.id}`} className="flow-st-row text-decoration-none">
      <span className={`flow-st-row-icon ${assignmentStateMeta(item.state).tone}`}>
        <i className="fa-solid fa-list-check" aria-hidden="true"></i>
      </span>
      <span className="flow-st-row-main">
        <span className="flow-st-row-title">{item.title}</span>
        <span className="flow-st-row-meta">
          {showClass && item.className ? `${item.className} · ` : ''}
          {item.state === 'reviewed' && item.attempt?.grade
            ? t('st.grade', { grade: item.attempt.grade })
            : item.state === 'submitted'
              ? t('st.waitingReview')
              : dueLabel(item.dueAt, timeZone, t)}
        </span>
      </span>
      <AssignmentStatus state={item.state} late={item.late} />
    </Link>
  );
}

/** Upcoming lessons as date tiles. */
export function UpcomingList({ items, timeZone, compact = false, emptyText }) {
  const { t } = useI18n();
  if (!items?.length) {
    return <div className="text-secondary small py-2">{emptyText ?? t('st.noUpcoming')}</div>;
  }
  return (
    <ul className="flow-st-upcoming">
      {items.map((item) => (
        <li key={item.key} className={`flow-st-upcoming-item ${item.status === 'cancelled' ? 'canceled' : ''}`}>
          <span className="flow-st-date-tile">
            <span className="flow-st-date-day">{formatDayLabel(item.startsAt, timeZone, t)}</span>
            <span className="flow-st-date-time">{formatTime(item.startsAt, timeZone, t)}</span>
          </span>
          <span className="flow-st-row-main">
            <span className="flow-st-row-title">{item.className}</span>
            <span className="flow-st-row-meta">
              {t('common.minutes', { n: item.durationMin })}{!compact && item.teacherName ? ` · ${item.teacherName}` : ''}
              {item.regular ? ` · ${t('st.weekly')}` : ''}
            </span>
          </span>
          {item.status === 'cancelled' ? (
            <StatusPill tone="danger">{t('sched.status.cancelled')}</StatusPill>
          ) : item.live ? (
            <Link href={`/student/classes/${item.classId}`} className="btn btn-sm btn-success">
              <i className="fa-solid fa-video me-1" aria-hidden="true"></i>
              {t('st.live')}
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
