'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import { apiRequest } from '@/lib/client-api';
import {
  DEFAULT_WORK_END,
  DEFAULT_WORK_START,
  LESSON_STATUSES,
  WEEKDAYS,
  addDays,
  buildTimeSlots,
  dateKeyInTimeZone,
  dayHeading,
  effectiveTimeZone,
  formatWeekRange,
  minutesFromTime,
  mondayOf,
  statusLabel,
  timeFromMinutes,
  timezoneLabel,
  uid,
  weekdayIndexOf,
  zonedParts,
  zonedTimeToUtc,
} from '@/lib/schedule';

const DURATIONS = [15, 30, 45, 60, 90];
const TIME_OPTIONS = Array.from({ length: 24 }, (_, index) => timeFromMinutes(index * 60));

function emptySchedule() {
  return { lessons: [], series: [], overrides: {} };
}

function normalizeSchedule(raw, timeZone) {
  if (!raw || typeof raw !== 'object') return emptySchedule();

  if (Array.isArray(raw)) {
    const weekStart = mondayOf(dateKeyInTimeZone(new Date(), timeZone));
    const lessons = raw
      .map((item) => {
        const weekday = WEEKDAYS.findIndex((day) => day.name === item.day);
        if (weekday < 0 || !item.time) return null;

        return {
          id: uid(),
          classId: null,
          className: item.name ?? item.className ?? 'Lesson',
          startsAt: zonedTimeToUtc(addDays(weekStart, weekday), item.time, timeZone),
          durationMin: Number.parseInt(item.duration, 10) || 30,
          status: LESSON_STATUSES.SCHEDULED,
          comments: [],
        };
      })
      .filter(Boolean);

    return { lessons, series: [], overrides: {} };
  }

  return {
    lessons: (Array.isArray(raw.lessons) ? raw.lessons : [])
      .filter((lesson) => lesson?.startsAt)
      .map((lesson) => ({
        ...lesson,
        durationMin: Number(lesson.durationMin) || 30,
        status: lesson.status ?? LESSON_STATUSES.SCHEDULED,
        comments: Array.isArray(lesson.comments) ? lesson.comments : [],
      })),
    series: (Array.isArray(raw.series) ? raw.series : [])
      .filter((series) => series?.time && Number.isInteger(series.weekday))
      .map((series) => ({
        ...series,
        durationMin: Number(series.durationMin) || 30,
        status: series.status ?? LESSON_STATUSES.SCHEDULED,
        comments: Array.isArray(series.comments) ? series.comments : [],
      })),
    overrides: raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {},
  };
}

function authorName(user, roleLabel) {
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  return fullName || user?.displayName || user?.email?.split('@')[0] || roleLabel;
}

export default function ScheduleView({ user }) {
  const isTeacher = Number(user?.role) === 2;
  const timeZone = useMemo(() => effectiveTimeZone(user), [user]);
  const storageKey = `flowedu_schedule_v2_${user?.id ?? 'guest'}`;
  const settingsKey = `flowedu_schedule_settings_${user?.id ?? 'guest'}`;

  const [schedule, setSchedule] = useState(emptySchedule);
  const [settings, setSettings] = useState({
    start: DEFAULT_WORK_START,
    end: DEFAULT_WORK_END,
  });
  const [loaded, setLoaded] = useState(false);
  const [weekStart, setWeekStart] = useState(null);
  const [classes, setClasses] = useState([]);
  const [newLesson, setNewLesson] = useState(null);
  const [form, setForm] = useState({
    classId: '',
    durationMin: 30,
    regular: false,
  });
  const [activeLesson, setActiveLesson] = useState(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [showHoursModal, setShowHoursModal] = useState(false);
  const [hoursDraft, setHoursDraft] = useState({ start: DEFAULT_WORK_START, end: DEFAULT_WORK_END });

  const serverSync = useRef({ enabled: false, last: '' });
  const [syncError, setSyncError] = useState('');

  useEffect(() => {
    let active = true;

    function readLocal() {
      let localSchedule = null;
      let localSettings = null;
      try {
        const raw = localStorage.getItem(storageKey) ?? localStorage.getItem('flowedu_schedule');
        if (raw) localSchedule = normalizeSchedule(JSON.parse(raw), timeZone);
      } catch {
        // Ignore an invalid saved value.
      }
      try {
        const rawSettings = localStorage.getItem(settingsKey);
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings);
          if (parsed?.start && parsed?.end) localSettings = { start: parsed.start, end: parsed.end };
        }
      } catch {
        // Ignore invalid saved working hours.
      }
      return { localSchedule, localSettings };
    }

    function apply(nextSchedule, nextSettings) {
      if (!active) return;
      setSchedule(nextSchedule ?? emptySchedule());
      if (nextSettings) setSettings(nextSettings);
      setWeekStart(mondayOf(dateKeyInTimeZone(new Date(), timeZone)));
      setLoaded(true);
    }

    if (!isTeacher) {
      const { localSchedule, localSettings } = readLocal();
      apply(localSchedule, localSettings);
      return () => {
        active = false;
      };
    }

    // Teachers keep their schedule on the server so students can see their lessons.
    apiRequest('/api/schedule')
      .then((saved) => {
        if (!active) return;
        const serverSettings = saved?.settings?.start && saved?.settings?.end
          ? { start: saved.settings.start, end: saved.settings.end }
          : null;
        if (saved?.data) {
          const nextSchedule = normalizeSchedule(saved.data, timeZone);
          const nextSettings = serverSettings ?? { start: DEFAULT_WORK_START, end: DEFAULT_WORK_END };
          serverSync.current = {
            enabled: true,
            last: JSON.stringify({ data: nextSchedule, settings: nextSettings }),
          };
          apply(nextSchedule, nextSettings);
          return;
        }
        // First visit since the schedule moved to the server: import this browser's copy once.
        const { localSchedule, localSettings } = readLocal();
        serverSync.current = { enabled: true, last: '' };
        apply(localSchedule, localSettings ?? serverSettings);
      })
      .catch(() => {
        if (!active) return;
        setSyncError('Could not load your schedule from the server. Changes are kept in this browser only.');
        const { localSchedule, localSettings } = readLocal();
        apply(localSchedule, localSettings);
      });

    return () => {
      active = false;
    };
  }, [storageKey, settingsKey, timeZone, isTeacher]);

  useEffect(() => {
    if (loaded) localStorage.setItem(storageKey, JSON.stringify(schedule));
  }, [schedule, loaded, storageKey]);

  useEffect(() => {
    if (loaded) localStorage.setItem(settingsKey, JSON.stringify(settings));
  }, [settings, loaded, settingsKey]);

  useEffect(() => {
    if (!loaded || !serverSync.current.enabled) return undefined;
    const payload = JSON.stringify({ data: schedule, settings });
    if (payload === serverSync.current.last) return undefined;
    const timeout = setTimeout(() => {
      apiRequest('/api/schedule', {
        method: 'PUT',
        body: JSON.stringify({ data: schedule, settings, timeZone }),
      })
        .then(() => {
          serverSync.current.last = payload;
          setSyncError('');
        })
        .catch((error) => {
          setSyncError(error?.message ? `Schedule was not saved: ${error.message}` : 'Schedule was not saved.');
        });
    }, 600);
    return () => clearTimeout(timeout);
  }, [schedule, settings, loaded, timeZone]);

  useEffect(() => {
    let active = true;

    apiRequest('/api/classes')
      .then((items) => {
        if (!active || !Array.isArray(items)) return;
        setClasses(
          items
            .filter((item) => item?.id && item?.name)
            .map((item) => ({ id: item.id, name: item.name })),
        );
      })
      .catch(() => {
        // Without classes the New lesson form explains what to do.
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = setTimeout(() => setNotice(''), 2600);
    return () => clearTimeout(timeout);
  }, [notice]);

  const weekDays = useMemo(
    () =>
      weekStart
        ? WEEKDAYS.map((day, index) => ({ ...day, dateKey: addDays(weekStart, index) }))
        : [],
    [weekStart],
  );

  const timeSlots = useMemo(
    () => buildTimeSlots(settings.start, settings.end),
    [settings.start, settings.end],
  );

  const lessonsBySlot = useMemo(() => {
    const map = new Map();
    const weekKeys = new Set(weekDays.map((day) => day.dateKey));
    const slotSet = new Set(timeSlots);

    function add(dateKey, time, lesson) {
      const key = `${dateKey}|${time}`;
      const current = map.get(key) ?? [];
      current.push(lesson);
      map.set(key, current);
    }

    schedule.lessons.forEach((lesson) => {
      const parts = zonedParts(lesson.startsAt, timeZone);
      if (weekKeys.has(parts.dateKey) && slotSet.has(parts.time)) {
        add(parts.dateKey, parts.time, {
          ...lesson,
          key: lesson.id,
          source: 'once',
          typeLabel: 'One-time',
        });
      }
    });

    schedule.series.forEach((series) => {
      if (!slotSet.has(series.time)) return;

      weekDays
        .filter((day) => day.index === series.weekday)
        .forEach((day) => {
          const overrideKey = `${series.id}|${day.dateKey}|${series.time}`;
          const override = schedule.overrides[overrideKey] ?? {};
          add(day.dateKey, series.time, {
            ...series,
            key: overrideKey,
            overrideKey,
            startsAt: zonedTimeToUtc(day.dateKey, series.time, timeZone),
            source: 'series',
            typeLabel: 'Regular',
            status: override.status ?? series.status ?? LESSON_STATUSES.SCHEDULED,
            comments: override.comments ?? series.comments ?? [],
          });
        });
    });

    return map;
  }, [schedule, weekDays, timeSlots, timeZone]);

  function shiftWeek(amount) {
    setWeekStart((current) => (current ? addDays(current, amount * 7) : current));
  }

  function openHoursModal() {
    setHoursDraft({ start: settings.start, end: settings.end });
    setShowHoursModal(true);
  }

  function updateHoursStart(value) {
    setHoursDraft((current) => {
      const start = minutesFromTime(value);
      const end = minutesFromTime(current.end);
      return {
        start: value,
        end: start > end ? value : current.end,
      };
    });
  }

  function updateHoursEnd(value) {
    if (minutesFromTime(value) < minutesFromTime(hoursDraft.start)) return;
    setHoursDraft((current) => ({ ...current, end: value }));
  }

  function saveWorkingHours(event) {
    event.preventDefault();
    setSettings(hoursDraft);
    setShowHoursModal(false);
    setNotice(`Working hours set to ${hoursDraft.start} to ${hoursDraft.end}.`);
  }

  function openNewLesson(dateKey, time) {
    if (!isTeacher) return;
    setActiveLesson(null);
    setCommentDraft('');
    setForm({
      classId: classes[0]?.id ?? '',
      durationMin: 30,
      regular: false,
    });
    setNewLesson({ dateKey, time });
  }

  function closeNewLesson() {
    setNewLesson(null);
  }

  function createLesson(event) {
    event.preventDefault();
    if (!newLesson) return;

    const selectedClass = classes.find((item) => item.id === form.classId) ?? classes[0];
    if (!selectedClass) return;

    const common = {
      classId: selectedClass.id,
      className: selectedClass.name,
      durationMin: Number(form.durationMin),
    };

    if (form.regular) {
      const series = {
        id: uid(),
        ...common,
        weekday: weekdayIndexOf(newLesson.dateKey),
        time: newLesson.time,
        status: LESSON_STATUSES.SCHEDULED,
        comments: [],
        createdAt: new Date().toISOString(),
      };
      setSchedule((current) => ({ ...current, series: [...current.series, series] }));
    } else {
      const lesson = {
        id: uid(),
        ...common,
        startsAt: zonedTimeToUtc(newLesson.dateKey, newLesson.time, timeZone),
        status: LESSON_STATUSES.SCHEDULED,
        comments: [],
        createdAt: new Date().toISOString(),
      };
      setSchedule((current) => ({ ...current, lessons: [...current.lessons, lesson] }));
    }

    closeNewLesson();
    setNotice('Lesson scheduled.');
  }

  function openLesson(lesson) {
    setNewLesson(null);
    setCommentDraft('');
    setActiveLesson({ ...lesson, comments: [...(lesson.comments ?? [])] });
  }

  function closeLesson() {
    setActiveLesson(null);
    setCommentDraft('');
  }

  function saveComment() {
    const text = commentDraft.trim();
    if (!text || !activeLesson) return;

    const roleLabel = isTeacher ? 'Teacher' : 'Student';
    const comment = {
      id: uid(),
      authorRole: roleLabel,
      authorName: authorName(user, roleLabel),
      text,
      createdAt: new Date().toISOString(),
    };

    setSchedule((current) => {
      if (activeLesson.source === 'series') {
        const key = activeLesson.overrideKey;
        const existing = current.overrides[key] ?? {
          status: activeLesson.status,
          comments: activeLesson.comments ?? [],
        };

        return {
          ...current,
          overrides: {
            ...current.overrides,
            [key]: { ...existing, comments: [...(existing.comments ?? []), comment] },
          },
        };
      }

      return {
        ...current,
        lessons: current.lessons.map((lesson) =>
          lesson.id === activeLesson.id
            ? { ...lesson, comments: [...(lesson.comments ?? []), comment] }
            : lesson,
        ),
      };
    });

    setActiveLesson((current) =>
      current ? { ...current, comments: [...(current.comments ?? []), comment] } : current,
    );
    setCommentDraft('');
    setNotice('Comment saved.');
  }

  function updateLessonStatus(status) {
    if (!activeLesson) return;

    setSchedule((current) => {
      if (activeLesson.source === 'series') {
        const key = activeLesson.overrideKey;
        const existing = current.overrides[key] ?? {
          status: activeLesson.status,
          comments: activeLesson.comments ?? [],
        };

        return {
          ...current,
          overrides: { ...current.overrides, [key]: { ...existing, status } },
        };
      }

      return {
        ...current,
        lessons: current.lessons.map((lesson) =>
          lesson.id === activeLesson.id ? { ...lesson, status } : lesson,
        ),
      };
    });

    setActiveLesson((current) => (current ? { ...current, status } : current));
    setNotice('Lesson status updated.');
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Schedule</h1>
          <span className="text-secondary small">Times shown in {timezoneLabel(timeZone)}</span>
        </div>
        {notice && <div className="flow-notice px-3 py-2">{notice}</div>}
      </div>

      {syncError && <div className="alert alert-warning py-2 small">{syncError}</div>}

      {!weekStart ? (
        <div className="flow-card p-5 text-center text-secondary">Loading schedule…</div>
      ) : (
        <>
          <div className="flow-card p-3 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary flow-schedule-nav"
                aria-label="Previous week"
                onClick={() => shiftWeek(-1)}
              >
                <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
              </button>
              <strong className="flow-schedule-range">{formatWeekRange(weekStart)}</strong>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary flow-schedule-nav"
                aria-label="Next week"
                onClick={() => shiftWeek(1)}
              >
                <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </button>
            </div>

            <div className="d-flex align-items-center gap-2">
              {isTeacher ? (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary flow-schedule-hours-button"
                  onClick={openHoursModal}
                >
                  <i className="fa-regular fa-clock me-2" aria-hidden="true"></i>
                  Set working hours
                </button>
              ) : (
                <span className="text-secondary small">Working hours</span>
              )}
              <span className="text-secondary small flow-schedule-hours-range">
                {settings.start} to {settings.end}
              </span>
            </div>
          </div>

          <div className="flow-card p-3 flow-schedule-card">
            <div className="flow-schedule-scroll">
              <div className="flow-schedule-grid" role="grid" aria-label="Weekly schedule">
                <div className="flow-schedule-corner">Time</div>
                {weekDays.map((day) => (
                  <div className="flow-schedule-day" key={day.dateKey}>
                    {dayHeading(day.dateKey)}
                  </div>
                ))}

                {timeSlots.map((slotTime) => (
                  <Fragment key={slotTime}>
                    <div className="flow-schedule-time">{slotTime}</div>
                    {weekDays.map((day) => {
                      const lessons = lessonsBySlot.get(`${day.dateKey}|${slotTime}`) ?? [];

                      return (
                        <div
                          className={`flow-schedule-cell ${isTeacher ? 'editable' : ''}`}
                          key={`${day.dateKey}-${slotTime}`}
                          role={isTeacher ? 'button' : undefined}
                          tabIndex={isTeacher ? 0 : undefined}
                          aria-label={
                            isTeacher
                              ? `Add lesson on ${dayHeading(day.dateKey)} at ${slotTime}`
                              : undefined
                          }
                          onClick={() => openNewLesson(day.dateKey, slotTime)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              openNewLesson(day.dateKey, slotTime);
                            }
                          }}
                        >
                          {lessons.map((lesson) => (
                            <button
                              type="button"
                              className={`flow-schedule-lesson status-${lesson.status}`}
                              key={lesson.key}
                              title={`${lesson.className} · ${statusLabel(lesson.status)}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                openLesson(lesson);
                              }}
                            >
                              <span className="flow-schedule-lesson-title">{lesson.className}</span>
                              <span className="flow-schedule-lesson-meta">
                                {lesson.durationMin} min · {lesson.typeLabel}
                                {lesson.comments?.length
                                  ? ` · ${lesson.comments.length} comment${lesson.comments.length === 1 ? '' : 's'}`
                                  : ''}
                              </span>
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </Fragment>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {newLesson && (
        <ModalShell title="New lesson" onClose={closeNewLesson}>
          <form onSubmit={createLesson} className="p-4">
            <div className="flow-schedule-modal-meta mb-4">
              <i className="fa-regular fa-calendar me-2" aria-hidden="true"></i>
              {dayHeading(newLesson.dateKey)}, {newLesson.time} · {timezoneLabel(timeZone)}
            </div>

            <div className="mb-3">
              <label className="flow-label" htmlFor="lesson-class">Class</label>
              {classes.length === 0 ? (
                <div className="alert alert-light border small mb-0">
                  You have no classes yet. Lessons are scheduled for a class, so{' '}
                  <a href="/teacher/create-class">create a class</a> first.
                </div>
              ) : (
                <select
                  id="lesson-class"
                  className="form-select"
                  value={form.classId}
                  onChange={(event) => setForm((current) => ({ ...current, classId: event.target.value }))}
                >
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="row g-3 mb-3">
              <div className="col-sm-6">
                <label className="flow-label" htmlFor="lesson-duration">Duration</label>
                <select
                  id="lesson-duration"
                  className="form-select"
                  value={form.durationMin}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      durationMin: Number(event.target.value),
                    }))
                  }
                >
                  {DURATIONS.map((duration) => (
                    <option key={duration} value={duration}>{duration} min</option>
                  ))}
                </select>
              </div>

              <div className="col-sm-6 d-flex align-items-center">
                <div className="form-check form-switch m-0">
                  <input
                    id="lesson-regular"
                    className="form-check-input"
                    type="checkbox"
                    role="switch"
                    checked={form.regular}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, regular: event.target.checked }))
                    }
                  />
                  <label className="form-check-label" htmlFor="lesson-regular">
                    Regular lesson
                  </label>
                </div>
              </div>
            </div>

            <div className="small text-secondary mb-4">
              {form.regular
                ? 'This lesson will repeat every week on the same day and time as Scheduled.'
                : 'This lesson will be created only once.'}
            </div>

            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={closeNewLesson}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={classes.length === 0}>
                Schedule lesson
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {activeLesson && (
        <ModalShell title="Lesson details" onClose={closeLesson}>
          <div className="p-4">
            <div className="flow-schedule-modal-meta mb-3">
              <i className="fa-regular fa-calendar me-2" aria-hidden="true"></i>
              {dayHeading(
                zonedParts(activeLesson.startsAt, timeZone).dateKey,
              )},{' '}
              {zonedParts(activeLesson.startsAt, timeZone).time} · {timezoneLabel(timeZone)}
            </div>

            <div className="flow-schedule-details mb-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <strong>{activeLesson.className}</strong>
                <span className={`flow-schedule-status status-${activeLesson.status}`}>
                  {statusLabel(activeLesson.status)}
                </span>
              </div>
              <div className="text-secondary small">
                {activeLesson.durationMin} min · {activeLesson.typeLabel}
              </div>
            </div>

            {isTeacher && (
              <div className="d-flex flex-wrap gap-2 mb-4">
                <button
                  type="button"
                  className={`btn btn-sm ${activeLesson.status === LESSON_STATUSES.COMPLETED ? 'btn-success' : 'btn-outline-success'}`}
                  onClick={() => updateLessonStatus(LESSON_STATUSES.COMPLETED)}
                >
                  <i className="fa-solid fa-check me-1" aria-hidden="true"></i>
                  Mark completed
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${activeLesson.status === LESSON_STATUSES.CANCELED ? 'btn-danger' : 'btn-outline-danger'}`}
                  onClick={() => updateLessonStatus(LESSON_STATUSES.CANCELED)}
                >
                  <i className="fa-solid fa-xmark me-1" aria-hidden="true"></i>
                  Cancel lesson
                </button>
              </div>
            )}

            <h2 className="h6 mb-2">Comments</h2>
            {activeLesson.comments?.length ? (
              <div className="flow-schedule-comments mb-3">
                {activeLesson.comments.map((comment) => (
                  <div className="flow-schedule-comment" key={comment.id}>
                    <div className="d-flex justify-content-between gap-2 small mb-1">
                      <strong>{comment.authorName}</strong>
                      <span className="text-secondary">{comment.authorRole}</span>
                    </div>
                    <div className="small">{comment.text}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-secondary small mb-3">No comments yet.</div>
            )}

            <label className="flow-label" htmlFor="lesson-comment">
              {isTeacher ? 'Teacher comment' : 'Student comment'}
            </label>
            <textarea
              id="lesson-comment"
              className="form-control mb-3"
              rows={3}
              value={commentDraft}
              placeholder={
                isTeacher
                  ? 'For example: the student was not well prepared for the lesson.'
                  : 'For example: the lesson did not happen because…'
              }
              onChange={(event) => setCommentDraft(event.target.value)}
            />
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={closeLesson}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!commentDraft.trim()}
                onClick={saveComment}
              >
                Save
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {isTeacher && showHoursModal && (
        <ModalShell title="Set working hours" onClose={() => setShowHoursModal(false)}>
          <form onSubmit={saveWorkingHours} className="p-4">
            <div className="row g-3">
              <div className="col-sm-6">
                <label className="flow-label" htmlFor="work-hours-start">From</label>
                <select
                  id="work-hours-start"
                  className="form-select"
                  value={hoursDraft.start}
                  onChange={(event) => updateHoursStart(event.target.value)}
                >
                  {TIME_OPTIONS.map((time) => (
                    <option key={time} value={time}>{time}</option>
                  ))}
                </select>
              </div>
              <div className="col-sm-6">
                <label className="flow-label" htmlFor="work-hours-end">To</label>
                <select
                  id="work-hours-end"
                  className="form-select"
                  value={hoursDraft.end}
                  onChange={(event) => updateHoursEnd(event.target.value)}
                >
                  {TIME_OPTIONS.map((time) => (
                    <option
                      key={time}
                      value={time}
                      disabled={minutesFromTime(time) < minutesFromTime(hoursDraft.start)}
                    >
                      {time}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-secondary small mt-3 mb-0">
              The end time is inclusive: {hoursDraft.end} is visible in the schedule.
            </p>
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowHoursModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">Save</button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
