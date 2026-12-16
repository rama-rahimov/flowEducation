'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import { apiRequest } from '@/lib/client-api';
import {
  AFTER_START_STATUSES,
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
  normalizeStatus,
  scheduleOccurrences,
  statusLabel,
  timeFromMinutes,
  timezoneLabel,
  typeLabel,
  uid,
  zonedParts,
  zonedTimeToUtc,
} from '@/lib/schedule';
import { useI18n } from '@/components/I18nProvider';
import { intlLocale } from '@/lib/i18n/config';

const DURATIONS = [15, 30, 45, 60, 90];
const TIME_OPTIONS = Array.from({ length: 24 }, (_, index) => timeFromMinutes(index * 60));
const STATUS_BUTTONS = [
  { status: LESSON_STATUSES.SCHEDULED, icon: 'fa-regular fa-calendar', tone: 'primary' },
  { status: LESSON_STATUSES.COMPLETED, icon: 'fa-solid fa-check', tone: 'success' },
  { status: LESSON_STATUSES.CANCELLED, icon: 'fa-solid fa-xmark', tone: 'danger' },
  { status: LESSON_STATUSES.NO_SHOW, icon: 'fa-solid fa-user-slash', tone: 'warning' },
  { status: LESSON_STATUSES.TEACHER_ABSENT, icon: 'fa-solid fa-person-walking-arrow-right', tone: 'secondary' },
];

function formatMoment(iso, timeZone, t) {
  return new Intl.DateTimeFormat(intlLocale(t.locale), {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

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
          type: 'one_time',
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
        type: 'one_time',
        durationMin: Number(lesson.durationMin) || 30,
        status: normalizeStatus(lesson.status),
        comments: Array.isArray(lesson.comments) ? lesson.comments : [],
      })),
    series: (Array.isArray(raw.series) ? raw.series : [])
      .filter((series) => series?.time && Number.isInteger(series.weekday))
      .map((series) => ({
        ...series,
        type: 'regular',
        durationMin: Number(series.durationMin) || 30,
        status: normalizeStatus(series.status),
        comments: Array.isArray(series.comments) ? series.comments : [],
      })),
    overrides: raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {},
  };
}

// Comment author role is stored in English ("Teacher" / "Student").
function roleWord(role, t) {
  if (role === 'Teacher') return t('sched.roleTeacher');
  if (role === 'Student') return t('tch.student');
  return role;
}

function authorName(user, roleLabel) {
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  return fullName || user?.displayName || user?.email?.split('@')[0] || roleLabel;
}

export default function ScheduleView({ user }) {
  const { t } = useI18n();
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
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [moveDraft, setMoveDraft] = useState(null);
  const [now, setNow] = useState(() => Date.now());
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
          serverSync.current = { enabled: true, last: JSON.stringify(nextSettings) };
          apply(nextSchedule, nextSettings);
          return;
        }
        // First visit since the schedule moved to the server: import this browser's copy once.
        const { localSchedule, localSettings } = readLocal();
        serverSync.current = { enabled: true, last: '' };
        apply(localSchedule, localSettings ?? serverSettings);
        if (localSchedule && (localSchedule.lessons.length || localSchedule.series.length)) {
          apiRequest('/api/schedule', {
            method: 'PUT',
            body: JSON.stringify({ data: localSchedule, timeZone }),
          })
            .then((result) => {
              if (active && result?.data) setSchedule(normalizeSchedule(result.data, timeZone));
            })
            .catch(() => {
              // The schedule stays on screen; lessons are saved one by one from now on.
            });
        }
      })
      .catch(() => {
        if (!active) return;
        setSyncError(t('sched.loadFailed'));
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
    // Only working hours are saved this way; lessons go through the lesson routes below.
    if (!loaded || !serverSync.current.enabled) return undefined;
    const payload = JSON.stringify(settings);
    if (payload === serverSync.current.last) return undefined;
    const timeout = setTimeout(() => {
      apiRequest('/api/schedule', {
        method: 'PUT',
        body: JSON.stringify({ settings, timeZone }),
      })
        .then(() => {
          serverSync.current.last = payload;
          setSyncError('');
        })
        .catch((error) => {
          setSyncError(error?.message ? t('sched.hoursNotSavedWhy', { error: error.message }) : t('sched.hoursNotSaved'));
        });
    }, 600);
    return () => clearTimeout(timeout);
  }, [settings, loaded, timeZone]);

  // Slots turn unavailable as time passes.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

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
    if (!weekStart) return map;
    const slotSet = new Set(timeSlots);

    scheduleOccurrences(schedule, weekStart, addDays(weekStart, 6), timeZone).forEach((lesson) => {
      if (!slotSet.has(lesson.time)) return;
      const key = `${lesson.dateKey}|${lesson.time}`;
      map.set(key, [...(map.get(key) ?? []), lesson]);
    });

    return map;
  }, [schedule, weekStart, timeSlots, timeZone]);

  function isPastSlot(dateKey, time) {
    return new Date(zonedTimeToUtc(dateKey, time, timeZone)).getTime() <= now;
  }

  /** Sends one lesson change to the API; the answer is the whole updated schedule. */
  async function changeLessons(path, body) {
    setBusy(true);
    setFormError('');
    try {
      const result = await apiRequest(`/api/schedule/lessons${path}`, {
        method: 'POST',
        body: JSON.stringify({ ...body, timeZone }),
      });
      if (result?.data) setSchedule(normalizeSchedule(result.data, timeZone));
      setSyncError('');
      return result;
    } catch (error) {
      setFormError(error?.message || t('sched.changeNotSaved'));
      return null;
    } finally {
      setBusy(false);
    }
  }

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
    setNotice(t('sched.hoursSet', { start: hoursDraft.start, end: hoursDraft.end }));
  }

  function openNewLesson(dateKey, time) {
    if (!isTeacher || isPastSlot(dateKey, time)) return;
    setActiveLesson(null);
    setCommentDraft('');
    setFormError('');
    setForm({
      classId: classes[0]?.id ?? '',
      durationMin: 30,
      regular: false,
    });
    setNewLesson({ dateKey, time });
  }

  function closeNewLesson() {
    setNewLesson(null);
    setFormError('');
  }

  async function createLesson(event) {
    event.preventDefault();
    if (!newLesson || busy) return;

    const selectedClass = classes.find((item) => item.id === form.classId) ?? classes[0];
    if (!selectedClass) return;
    if (isPastSlot(newLesson.dateKey, newLesson.time)) {
      setFormError(t('sched.pastSlot'));
      return;
    }

    const result = await changeLessons('', {
      classId: selectedClass.id,
      type: form.regular ? 'regular' : 'one_time',
      date: newLesson.dateKey,
      time: newLesson.time,
      durationMin: Number(form.durationMin),
    });
    if (!result) return;

    closeNewLesson();
    setNotice(t('sched.scheduled'));
  }

  function openLesson(lesson) {
    setNewLesson(null);
    setCommentDraft('');
    setFormError('');
    setMoveDraft(null);
    setActiveLesson({ ...lesson, comments: [...(lesson.comments ?? [])] });
  }

  function closeLesson() {
    setActiveLesson(null);
    setCommentDraft('');
    setFormError('');
    setMoveDraft(null);
  }

  /** The open lesson as it is in the schedule now (after a change), by its key. */
  function refreshActive(data, key) {
    if (!data || !key) return;
    const fresh = normalizeSchedule(data, timeZone);
    const days = [];
    if (key.includes('|')) {
      days.push(key.split('|')[1]);
      const movedTo = fresh.overrides[key]?.movedTo;
      if (movedTo) days.push(zonedParts(movedTo, timeZone).dateKey);
    } else {
      const found = fresh.lessons.find((item) => item.id === key);
      if (found) days.push(zonedParts(found.startsAt, timeZone).dateKey);
    }
    const lesson = days
      .map((day) => scheduleOccurrences(fresh, day, day, timeZone).find((item) => item.key === key))
      .find(Boolean);
    if (lesson) setActiveLesson({ ...lesson, comments: [...(lesson.comments ?? [])] });
    else closeLesson();
  }

  async function saveComment() {
    const text = commentDraft.trim();
    if (!text || !activeLesson || busy) return;

    const result = await changeLessons('/comments', { key: activeLesson.key, text });
    if (!result) return;
    refreshActive(result.data, activeLesson.key);
    setCommentDraft('');
    setNotice(t('sched.commentSaved'));
  }

  function statusBlocked(status, lesson = activeLesson) {
    return AFTER_START_STATUSES.includes(status) && new Date(lesson.startsAt).getTime() > now;
  }

  async function updateLessonStatus(status) {
    if (!activeLesson || busy || status === activeLesson.status) return;
    if (statusBlocked(status)) {
      setFormError(t('sched.afterStartOnly', { status: statusLabel(status, t) }));
      return;
    }

    const result = await changeLessons('/status', { key: activeLesson.key, status });
    if (!result) return;
    refreshActive(result.data, activeLesson.key);
    setNotice(t('sched.statusUpdated'));
  }

  function openMove() {
    if (!activeLesson) return;
    const parts = zonedParts(activeLesson.startsAt, timeZone);
    const today = dateKeyInTimeZone(new Date(now), timeZone);
    setFormError('');
    setMoveDraft({
      date: parts.dateKey < today ? today : parts.dateKey,
      time: parts.time,
      durationMin: activeLesson.durationMin,
      scope: 'single',
    });
  }

  async function moveLesson(event) {
    event.preventDefault();
    if (!activeLesson || !moveDraft || busy) return;
    if (isPastSlot(moveDraft.date, moveDraft.time)) {
      setFormError(t('sched.pastDateTime'));
      return;
    }

    const result = await changeLessons('/reschedule', {
      key: activeLesson.key,
      date: moveDraft.date,
      time: moveDraft.time,
      durationMin: Number(moveDraft.durationMin),
      scope: activeLesson.source === 'series' ? moveDraft.scope : 'single',
    });
    if (!result) return;
    setMoveDraft(null);
    refreshActive(result.data, result.key);
    setNotice(t('sched.rescheduled'));
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">{t('nav.schedule')}</h1>
          <span className="text-secondary small">{t('sched.timesIn', { zone: timezoneLabel(timeZone) })}</span>
        </div>
        {notice && <div className="flow-notice px-3 py-2">{notice}</div>}
      </div>

      {syncError && <div className="alert alert-warning py-2 small">{syncError}</div>}

      {!weekStart ? (
        <div className="flow-card p-5 text-center text-secondary">{t('sched.loading')}</div>
      ) : (
        <>
          <div className="flow-card p-3 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary flow-schedule-nav"
                aria-label={t('sched.prevWeek')}
                onClick={() => shiftWeek(-1)}
              >
                <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
              </button>
              <strong className="flow-schedule-range">{formatWeekRange(weekStart, t)}</strong>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary flow-schedule-nav"
                aria-label={t('sched.nextWeek')}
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
                  {t('sched.setHours')}
                </button>
              ) : (
                <span className="text-secondary small">{t('sched.hours')}</span>
              )}
              <span className="text-secondary small flow-schedule-hours-range">
                {settings.start}–{settings.end}
              </span>
            </div>
          </div>

          <div className="flow-card p-3 flow-schedule-card">
            <div className="flow-schedule-scroll">
              <div className="flow-schedule-grid" role="grid" aria-label={t('sched.weekly')}>
                <div className="flow-schedule-corner">{t('common.time')}</div>
                {weekDays.map((day) => (
                  <div className="flow-schedule-day" key={day.dateKey}>
                    {dayHeading(day.dateKey, t)}
                  </div>
                ))}

                {timeSlots.map((slotTime) => (
                  <Fragment key={slotTime}>
                    <div className="flow-schedule-time">{slotTime}</div>
                    {weekDays.map((day) => {
                      const lessons = lessonsBySlot.get(`${day.dateKey}|${slotTime}`) ?? [];
                      // Past slots stay visible but new lessons cannot be added there.
                      const past = isPastSlot(day.dateKey, slotTime);
                      const editable = isTeacher && !past;

                      return (
                        <div
                          className={`flow-schedule-cell ${editable ? 'editable' : ''} ${past ? 'past' : ''}`}
                          key={`${day.dateKey}-${slotTime}`}
                          role={editable ? 'button' : undefined}
                          tabIndex={editable ? 0 : undefined}
                          aria-disabled={isTeacher && past ? true : undefined}
                          aria-label={
                            editable
                              ? t('sched.addAt', { day: dayHeading(day.dateKey, t), time: slotTime })
                              : undefined
                          }
                          onClick={() => openNewLesson(day.dateKey, slotTime)}
                          onKeyDown={(event) => {
                            if (editable && (event.key === 'Enter' || event.key === ' ')) {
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
                              title={`${lesson.className} · ${statusLabel(lesson.status, t)}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                openLesson(lesson);
                              }}
                            >
                              <span className="flow-schedule-lesson-title">{lesson.className}</span>
                              <span className="flow-schedule-lesson-meta">
                                {t('common.minutes', { n: lesson.durationMin })} · {typeLabel(lesson.type, t)}
                                {lesson.status !== LESSON_STATUSES.SCHEDULED ? ` · ${statusLabel(lesson.status, t)}` : ''}
                                {lesson.moved || (lesson.source === 'once' && lesson.history?.length) ? ` · ${t('sched.moved')}` : ''}
                                {lesson.comments?.length
                                  ? ` · ${t('sched.commentCount', { count: lesson.comments.length })}`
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
        <ModalShell title={t('sched.newLesson')} onClose={closeNewLesson}>
          <form onSubmit={createLesson} className="p-4">
            <div className="flow-schedule-modal-meta mb-4">
              <i className="fa-regular fa-calendar me-2" aria-hidden="true"></i>
              {dayHeading(newLesson.dateKey, t)}, {newLesson.time} · {timezoneLabel(timeZone)}
            </div>

            <div className="mb-3">
              <label className="flow-label" htmlFor="lesson-class">{t('st.class')}</label>
              {classes.length === 0 ? (
                <div className="alert alert-light border small mb-0">
                  {t('sched.noClassesBefore')}{' '}
                  <a href="/teacher/create-class">{t('sched.createClassLink')}</a>{t('cls.noStudentsAfter')}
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
                <label className="flow-label" htmlFor="lesson-duration">{t('sched.duration')}</label>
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
                    <option key={duration} value={duration}>{t('common.minutes', { n: duration })}</option>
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
                    {t('sched.regularLesson')}
                  </label>
                </div>
              </div>
            </div>

            <div className="small text-secondary mb-4">
              {form.regular
                ? t('sched.regularHint')
                : t('sched.oneTimeHint')}
            </div>

            {formError && <div className="alert alert-danger py-2 small">{formError}</div>}

            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={closeNewLesson}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={classes.length === 0 || busy}>
                {t('sched.scheduleLesson')}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {activeLesson && (
        <ModalShell title={t('sched.details')} onClose={closeLesson}>
          <div className="p-4">
            <div className="flow-schedule-modal-meta mb-3">
              <i className="fa-regular fa-calendar me-2" aria-hidden="true"></i>
              {dayHeading(
                zonedParts(activeLesson.startsAt, timeZone).dateKey,
                t,
              )},{' '}
              {zonedParts(activeLesson.startsAt, timeZone).time} · {timezoneLabel(timeZone)}
            </div>

            <div className="flow-schedule-details mb-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <strong>{activeLesson.className}</strong>
                <span className={`flow-schedule-status status-${activeLesson.status}`}>
                  {statusLabel(activeLesson.status, t)}
                </span>
              </div>
              <div className="text-secondary small">
                {t('common.minutes', { n: activeLesson.durationMin })} · {typeLabel(activeLesson.type, t)}
              </div>
            </div>

            {isTeacher && (
              <div className="d-flex flex-wrap gap-2 mb-3">
                {STATUS_BUTTONS.map(({ status, icon, tone }) => {
                  const current = activeLesson.status === status;
                  const blocked = statusBlocked(status);
                  return (
                    <button
                      type="button"
                      key={status}
                      className={`btn btn-sm ${current ? `btn-${tone}` : `btn-outline-${tone}`}`}
                      disabled={busy || blocked}
                      aria-pressed={current}
                      title={blocked ? t('sched.availableAfterStart') : undefined}
                      onClick={() => updateLessonStatus(status)}
                    >
                      <i className={`${icon} me-1`} aria-hidden="true"></i>
                      {statusLabel(status, t)}
                    </button>
                  );
                })}
              </div>
            )}

            {isTeacher && activeLesson.status === LESSON_STATUSES.SCHEDULED && !moveDraft && (
              <button type="button" className="btn btn-sm btn-outline-secondary mb-4" onClick={openMove} disabled={busy}>
                <i className="fa-regular fa-calendar-plus me-1" aria-hidden="true"></i>
                {t('sched.reschedule')}
              </button>
            )}

            {isTeacher && moveDraft && (
              <form className="flow-schedule-details mb-4" onSubmit={moveLesson}>
                <h2 className="h6 mb-3">{t('sched.rescheduleLesson')}</h2>
                <div className="row g-2 mb-3">
                  <div className="col-sm-5">
                    <label className="flow-label" htmlFor="move-date">{t('sched.newDate')}</label>
                    <input
                      id="move-date"
                      type="date"
                      className="form-control"
                      required
                      min={dateKeyInTimeZone(new Date(now), timeZone)}
                      value={moveDraft.date}
                      onChange={(event) => setMoveDraft((current) => ({ ...current, date: event.target.value }))}
                    />
                  </div>
                  <div className="col-sm-4">
                    <label className="flow-label" htmlFor="move-time">{t('common.time')}</label>
                    <select
                      id="move-time"
                      className="form-select"
                      value={moveDraft.time}
                      onChange={(event) => setMoveDraft((current) => ({ ...current, time: event.target.value }))}
                    >
                      {[...new Set([...TIME_OPTIONS, moveDraft.time])].sort().map((time) => (
                        <option key={time} value={time} disabled={moveDraft.date ? isPastSlot(moveDraft.date, time) : false}>
                          {time}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-sm-3">
                    <label className="flow-label" htmlFor="move-duration">{t('sched.duration')}</label>
                    <select
                      id="move-duration"
                      className="form-select"
                      value={moveDraft.durationMin}
                      onChange={(event) =>
                        setMoveDraft((current) => ({ ...current, durationMin: Number(event.target.value) }))
                      }
                    >
                      {[...new Set([...DURATIONS, Number(moveDraft.durationMin)])].sort((x, y) => x - y).map((duration) => (
                        <option key={duration} value={duration}>{t('common.minutes', { n: duration })}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeLesson.source === 'series' && (
                  <div className="mb-3">
                    <div className="form-check">
                      <input
                        id="move-scope-single"
                        className="form-check-input"
                        type="radio"
                        name="move-scope"
                        checked={moveDraft.scope === 'single'}
                        onChange={() => setMoveDraft((current) => ({ ...current, scope: 'single' }))}
                      />
                      <label className="form-check-label small" htmlFor="move-scope-single">
                        {t('sched.onlyThis')}
                      </label>
                    </div>
                    <div className="form-check">
                      <input
                        id="move-scope-following"
                        className="form-check-input"
                        type="radio"
                        name="move-scope"
                        checked={moveDraft.scope === 'following'}
                        onChange={() => setMoveDraft((current) => ({ ...current, scope: 'following' }))}
                      />
                      <label className="form-check-label small" htmlFor="move-scope-following">
                        {t('sched.thisAndFollowing')}
                      </label>
                    </div>
                  </div>
                )}

                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setMoveDraft(null)}>
                    {t('common.back')}
                  </button>
                  <button type="submit" className="btn btn-sm btn-primary" disabled={busy || !moveDraft.date}>
                    {t('sched.move')}
                  </button>
                </div>
              </form>
            )}

            {formError && <div className="alert alert-danger py-2 small">{formError}</div>}

            {activeLesson.history?.length > 0 && (
              <div className="mb-4">
                <h2 className="h6 mb-2">{t('sched.history')}</h2>
                <ul className="list-unstyled small mb-0">
                  {activeLesson.history.map((entry, index) => (
                    <li key={`${entry.changedAt}-${index}`} className="text-secondary">
                      <i className="fa-solid fa-arrow-right-arrow-left me-1" aria-hidden="true"></i>
                      {formatMoment(entry.fromStartsAt, timeZone, t)} → {formatMoment(entry.toStartsAt, timeZone, t)}
                      {entry.scope === 'following' ? ` · ${t('sched.andFollowing')}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <h2 className="h6 mb-2">{t('sched.comments')}</h2>
            {activeLesson.comments?.length ? (
              <div className="flow-schedule-comments mb-3">
                {activeLesson.comments.map((comment) => (
                  <div className="flow-schedule-comment" key={comment.id}>
                    <div className="d-flex justify-content-between gap-2 small mb-1">
                      <strong>{comment.authorName}</strong>
                      <span className="text-secondary">{roleWord(comment.authorRole, t)}</span>
                    </div>
                    <div className="small">{comment.text}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-secondary small mb-3">{t('sched.noComments')}</div>
            )}

            <label className="flow-label" htmlFor="lesson-comment">
              {isTeacher ? t('sched.teacherComment') : t('sched.studentComment')}
            </label>
            <textarea
              id="lesson-comment"
              className="form-control mb-3"
              rows={3}
              value={commentDraft}
              placeholder={
                isTeacher
                  ? t('sched.teacherCommentPh')
                  : t('sched.studentCommentPh')
              }
              onChange={(event) => setCommentDraft(event.target.value)}
            />
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={closeLesson}>
                {t('common.close')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!commentDraft.trim() || busy}
                onClick={saveComment}
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {isTeacher && showHoursModal && (
        <ModalShell title={t('sched.setHours')} onClose={() => setShowHoursModal(false)}>
          <form onSubmit={saveWorkingHours} className="p-4">
            <div className="row g-3">
              <div className="col-sm-6">
                <label className="flow-label" htmlFor="work-hours-start">{t('sched.from')}</label>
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
                <label className="flow-label" htmlFor="work-hours-end">{t('sched.to')}</label>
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
              {t('sched.endInclusive', { end: hoursDraft.end })}
            </p>
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowHoursModal(false)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-primary">{t('common.save')}</button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
