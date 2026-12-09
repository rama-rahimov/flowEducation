'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DEFAULT_COVER } from '@/lib/materials';
import {
  firstNameOf,
  formatDate,
  greetingFor,
  relativeTime,
  studentApi,
  userTimeZone,
} from '@/lib/student';
import {
  AssignmentRow,
  EmptyState,
  LoadingBlock,
  ProgressBar,
  ProgressRing,
  UpcomingList,
} from '@/components/student/StudentUi';

const ACTIVITY_ICONS = {
  completed: { icon: 'fa-flag-checkered', tone: 'success' },
  submitted: { icon: 'fa-paper-plane', tone: 'primary' },
  reviewed: { icon: 'fa-circle-check', tone: 'success' },
  progress: { icon: 'fa-pen', tone: 'info' },
  words: { icon: 'fa-book-open', tone: 'warning' },
};

const ACTIVITY_LABELS = {
  completed: 'Lesson completed',
  submitted: 'Assignment submitted',
  reviewed: 'Assignment reviewed',
  progress: 'Lesson in progress',
  words: 'Vocabulary',
};

function StreakWeek({ week }) {
  return (
    <div className="flow-st-week" aria-label="Study days this week">
      {(week ?? []).map((day) => (
        <span
          key={day.day}
          className={`flow-st-week-dot ${day.active ? 'active' : ''}`}
          title={`${day.day}${day.active ? ' · studied' : ''}`}
        >
          {new Intl.DateTimeFormat('en-GB', { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${day.day}T12:00:00Z`))}
        </span>
      ))}
    </div>
  );
}

function ContinueCard({ data }) {
  const item = data.continue;
  if (item) {
    return (
      <div className="flow-card flow-st-hero">
        <img src={item.image || DEFAULT_COVER} alt="" className="flow-st-hero-cover" />
        <div className="flow-st-hero-body">
          <div className="flow-mb-eyebrow">{item.assignmentId ? 'Continue your assignment' : 'Continue where you left off'}</div>
          <h2 className="h4 mb-1 text-truncate" title={item.title}>{item.title}</h2>
          <div className="text-secondary small mb-3">
            {item.level ? `${item.level} · ` : ''}Last opened {relativeTime(item.updatedAt)}
          </div>
          <div className="d-flex align-items-center gap-3 mb-3">
            <div className="flex-grow-1"><ProgressBar value={item.progress} label="Lesson progress" /></div>
            <span className="fw-semibold small">{item.progress}%</span>
          </div>
          <Link href={item.href} className="btn btn-primary">
            <i className="fa-solid fa-play me-2" aria-hidden="true"></i>
            Continue
          </Link>
        </div>
      </div>
    );
  }
  if (data.suggestion) {
    return (
      <div className="flow-card flow-st-hero">
        <img src={data.suggestion.image || DEFAULT_COVER} alt="" className="flow-st-hero-cover" />
        <div className="flow-st-hero-body">
          <div className="flow-mb-eyebrow">Ready when you are</div>
          <h2 className="h4 mb-1 text-truncate" title={data.suggestion.title}>{data.suggestion.title}</h2>
          <div className="text-secondary small mb-3">A new lesson from your teacher is waiting for you.</div>
          <Link href={data.suggestion.href} className="btn btn-primary">
            <i className="fa-solid fa-play me-2" aria-hidden="true"></i>
            Start lesson
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="flow-card flow-st-hero flow-st-hero-empty">
      <span className="flow-material-choice-icon"><i className="fa-solid fa-graduation-cap" aria-hidden="true"></i></span>
      <div className="flow-st-hero-body">
        <h2 className="h5 mb-1">You are all caught up</h2>
        <div className="text-secondary small mb-3">
          {data.progress.lessonsTotal
            ? 'Every lesson you started is finished. Review a lesson or practise your words.'
            : 'Lessons your teacher shares with your classes will appear here.'}
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link href="/student/lessons" className="btn btn-outline-primary btn-sm">My Lessons</Link>
          <Link href="/student/words" className="btn btn-outline-primary btn-sm">Practise words</Link>
        </div>
      </div>
    </div>
  );
}

export default function StudentDashboard({ user }) {
  const timeZone = userTimeZone(user);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    studentApi.dashboard().then(setData).catch((loadError) => setError(loadError.message));
  }, []);

  const name = firstNameOf(user, data?.user?.name?.split(' ')[0] ?? '');

  return (
    <div className="flow-st-page">
      <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div className="flow-min-0">
          <div className="text-secondary small mb-1">{formatDate(new Date(), timeZone)}</div>
          <h1 className="h3 mb-0">{greetingFor(new Date(), timeZone)}{name ? `, ${name}` : ''}</h1>
        </div>
        {data && (
          <div className="flow-st-streak">
            <span className={`flow-st-streak-count ${data.words.streak ? 'on' : ''}`}>
              <i className="fa-solid fa-fire" aria-hidden="true"></i>
              {data.words.streak} day{data.words.streak === 1 ? '' : 's'} in a row
            </span>
            <StreakWeek week={data.words.week} />
          </div>
        )}
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!data && !error && <LoadingBlock label="Loading your dashboard…" />}

      {data && (
        <div className="row g-3">
          <div className="col-lg-8 d-flex flex-column gap-3">
            <ContinueCard data={data} />

            <section className="flow-card p-4">
              <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                <h2 className="h5 mb-0">Needs your attention</h2>
                <Link href="/student/assignments" className="small text-decoration-none">All assignments</Link>
              </div>
              {data.attention.length ? (
                <div className="flow-st-rows">
                  {data.attention.map((item) => <AssignmentRow key={item.id} item={item} timeZone={timeZone} />)}
                </div>
              ) : (
                <div className="text-secondary small">
                  <i className="fa-solid fa-circle-check text-success me-2" aria-hidden="true"></i>
                  No open assignments. Nice work!
                </div>
              )}
            </section>

            <section className="flow-card p-4">
              <h2 className="h5 mb-3">Recent activity</h2>
              {data.activity.length ? (
                <ul className="flow-st-timeline">
                  {data.activity.map((item, index) => {
                    const meta = ACTIVITY_ICONS[item.kind] ?? ACTIVITY_ICONS.progress;
                    return (
                      <li key={`${item.kind}-${item.at}-${index}`}>
                        <span className={`flow-st-row-icon ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} aria-hidden="true"></i></span>
                        <span className="flow-st-row-main">
                          <span className="flow-st-row-meta">{ACTIVITY_LABELS[item.kind]} · {relativeTime(item.at)}</span>
                          {item.href ? (
                            <Link href={item.href} className="flow-st-row-title text-decoration-none">{item.title}</Link>
                          ) : (
                            <span className="flow-st-row-title">{item.title}</span>
                          )}
                          {item.detail && <span className="flow-st-row-meta">{item.detail}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="text-secondary small">Your lessons, assignments and words will show up here.</div>
              )}
            </section>
          </div>

          <div className="col-lg-4 d-flex flex-column gap-3">
            <section className="flow-card p-4">
              <h2 className="h5 mb-3">Your progress</h2>
              <div className="d-flex align-items-center gap-3">
                <ProgressRing value={data.progress.overall} label="overall" />
                <ul className="flow-st-stats">
                  <li>
                    <span className="flow-st-stat-value">{data.progress.lessonsCompleted}<small>/{data.progress.lessonsTotal}</small></span>
                    <span className="flow-st-stat-label">lessons completed</span>
                  </li>
                  <li>
                    <span className="flow-st-stat-value">{data.progress.assignmentsDone}</span>
                    <span className="flow-st-stat-label">
                      assignments done · {data.progress.assignmentsPending} pending
                    </span>
                  </li>
                  <li>
                    <span className="flow-st-stat-value">{data.words.learned}</span>
                    <span className="flow-st-stat-label">words learned</span>
                  </li>
                </ul>
              </div>
            </section>

            <section className="flow-card p-4">
              <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                <h2 className="h5 mb-0">Upcoming lessons</h2>
                <Link href="/student/schedule" className="small text-decoration-none">Schedule</Link>
              </div>
              <UpcomingList items={data.upcoming} timeZone={timeZone} compact />
            </section>

            <section className="flow-card p-4 flow-st-words-card">
              <div className="d-flex align-items-center gap-3">
                <span className="flow-material-choice-icon mb-0"><i className="fa-solid fa-book-open" aria-hidden="true"></i></span>
                <div className="flex-grow-1 flow-min-0">
                  <div className="fw-semibold">
                    {data.words.review
                      ? `${data.words.review} word${data.words.review === 1 ? '' : 's'} to review`
                      : data.words.toLearn
                        ? `${data.words.toLearn} word${data.words.toLearn === 1 ? '' : 's'} to learn`
                        : 'Your dictionary'}
                  </div>
                  <div className="text-secondary small">
                    {data.words.total ? `${data.words.total} saved · ${data.words.learnedThisWeek} learned this week` : 'Save words from lessons to practise them.'}
                  </div>
                </div>
              </div>
              <Link href="/student/words" className="btn btn-outline-primary btn-sm w-100 mt-3">
                {data.words.review || data.words.toLearn ? 'Practise now' : 'Open My Words'}
              </Link>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
