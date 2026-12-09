'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import ClassCallPanel from '@/components/ClassCallPanel';
import ClassScheduleSummary from '@/components/student/ClassScheduleSummary';
import useIncomingCall from '@/components/student/useIncomingCall';
import { EmptyState, LoadingBlock, PageHeader, StatusPill } from '@/components/student/StudentUi';
import { lessonTypeLabel } from '@/lib/class-utils';
import { formatDayLabel, formatTime, studentApi, userTimeZone } from '@/lib/student';

export default function StudentClasses({ user }) {
  const timeZone = userTimeZone(user);
  const [classes, setClasses] = useState(null);
  const [error, setError] = useState('');
  const incoming = useIncomingCall();

  useEffect(() => {
    studentApi.classes().then(setClasses).catch((loadError) => setError(loadError.message));
  }, []);

  return (
    <div className="flow-st-page">
      <PageHeader
        title="My Classes"
        subtitle={classes ? `${classes.length} class${classes.length === 1 ? '' : 'es'}` : undefined}
        actions={<Link href="/student/schedule" className="btn btn-outline-primary btn-sm"><i className="fa-solid fa-calendar-days me-1" aria-hidden="true"></i>Schedule</Link>}
      />

      {(error || incoming.error) && <div className="alert alert-danger py-2 small">{error || incoming.error}</div>}
      {incoming.call && incoming.call.state !== 'idle' && <ClassCallPanel call={incoming.call} variant="student" onAnswer={incoming.answer} onDecline={incoming.decline} onEnd={incoming.end} />}

      {!classes && !error && <LoadingBlock />}
      {classes && !classes.length && (
        <EmptyState icon="fa-users" title="You are not in a class yet">
          Your teacher adds you to a class. Then you will see it here with its schedule, materials and chat.
        </EmptyState>
      )}

      {classes?.length > 0 && (
        <div className="row g-3">
          {classes.map((item) => (
            <div className="col-md-6 col-xl-4" key={item.id}>
              <article className="flow-card h-100 flow-st-class-card">
                <Link href={`/student/classes/${item.id}`} className="flow-st-class-head text-decoration-none">
                  <span className="flow-st-class-photo">
                    {item.image ? <img src={item.image} alt="" /> : <i className="fa-solid fa-users" aria-hidden="true"></i>}
                  </span>
                  <span className="flow-min-0">
                    <span className="flow-st-row-title d-block text-truncate">{item.name}</span>
                    <span className="flow-st-row-meta">{lessonTypeLabel(item)} · {item.memberCount} member{item.memberCount === 1 ? '' : 's'}</span>
                  </span>
                </Link>
                <div className="flow-st-class-body">
                  <div className="d-flex align-items-center gap-2">
                    <Avatar userId={item.teacher.id} name={item.teacher.name} photo={item.teacher.avatarUrl} className="flow-st-avatar-sm" />
                    <span className="small"><span className="text-secondary">Teacher</span> · {item.teacher.name}</span>
                  </div>
                  <div className="small"><ClassScheduleSummary pattern={item.pattern} timeZone={timeZone} /></div>
                  <div className="small">
                    <i className="fa-regular fa-calendar me-2" aria-hidden="true"></i>
                    {item.nextLesson
                      ? <>Next: <strong>{formatDayLabel(item.nextLesson.startsAt, timeZone)}, {formatTime(item.nextLesson.startsAt, timeZone)}</strong></>
                      : <span className="text-secondary">No upcoming lesson</span>}
                    {item.nextLesson?.live && <StatusPill tone="success" icon="fa-video">Live now</StatusPill>}
                  </div>
                  <div className="d-flex flex-wrap gap-2 small">
                    <StatusPill tone="neutral" icon="fa-folder-open">{item.materialCount} material{item.materialCount === 1 ? '' : 's'}</StatusPill>
                    {item.openAssignments > 0 && (
                      <StatusPill tone="warning" icon="fa-list-check">{item.openAssignments} open assignment{item.openAssignments === 1 ? '' : 's'}</StatusPill>
                    )}
                  </div>
                </div>
                <div className="flow-st-class-foot">
                  <Link href={`/student/classes/${item.id}`} className="btn btn-primary btn-sm flex-fill">Open class</Link>
                  <Link href={`/student/classes/${item.id}?tab=chat`} className="btn btn-outline-primary btn-sm" aria-label={`Chat of ${item.name}`} title="Class chat">
                    <i className="fa-solid fa-comments" aria-hidden="true"></i>
                  </Link>
                </div>
              </article>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
