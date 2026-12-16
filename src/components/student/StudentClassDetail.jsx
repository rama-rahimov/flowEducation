'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Avatar from '@/components/Avatar';
import ClassCallPanel from '@/components/ClassCallPanel';
import ClassChatPanel from '@/components/student/ClassChatPanel';
import ClassScheduleSummary from '@/components/student/ClassScheduleSummary';
import LessonCard from '@/components/student/LessonCard';
import useIncomingCall from '@/components/student/useIncomingCall';
import { AssignmentRow, EmptyState, LoadingBlock, UpcomingList } from '@/components/student/StudentUi';
import { lessonTypeLabel } from '@/lib/class-utils';
import { useI18n } from '@/components/I18nProvider';
import { studentApi, userTimeZone } from '@/lib/student';

const TABS = [
  { id: 'overview', label: 'st.tab.overview', icon: 'fa-circle-info' },
  { id: 'materials', label: 'nav.materials', icon: 'fa-folder-open' },
  { id: 'people', label: 'st.tab.people', icon: 'fa-user-group' },
  { id: 'chat', label: 'st.tab.chat', icon: 'fa-comments' },
];

export default function StudentClassDetail({ classId, user }) {
  const { t } = useI18n();
  const timeZone = userTimeZone(user);
  const router = useRouter();
  const params = useSearchParams();
  const tab = TABS.some((item) => item.id === params.get('tab')) ? params.get('tab') : 'overview';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const incoming = useIncomingCall();

  useEffect(() => {
    studentApi.classDetail(classId).then(setData).catch((loadError) => setError(loadError.message));
  }, [classId]);

  function openTab(id) {
    router.replace(id === 'overview' ? `/student/classes/${classId}` : `/student/classes/${classId}?tab=${id}`, { scroll: false });
  }

  if (error) {
    return (
      <div className="flow-st-page">
        <Link href="/student/classes" className="btn btn-link btn-sm p-0 mb-3 text-decoration-none">
          <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>{t('nav.myClasses')}
        </Link>
        <div className="alert alert-danger py-2 small">{error}</div>
      </div>
    );
  }
  if (!data) return <LoadingBlock />;

  const call = incoming.call?.className === data.name || incoming.call?.state === 'active' ? incoming.call : null;

  return (
    <div className="flow-st-page flow-class-open">
      <Link href="/student/classes" className="btn btn-link btn-sm p-0 mb-3 text-decoration-none">
        <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>{t('nav.myClasses')}
      </Link>

      <header className="flow-card p-3 p-md-4 mb-3 flow-st-class-hero">
        <span className="flow-st-class-photo lg">
          {data.image ? <img src={data.image} alt="" /> : <i className="fa-solid fa-users" aria-hidden="true"></i>}
        </span>
        <div className="flow-min-0 flex-grow-1">
          <h1 className="h4 mb-1 text-truncate">{data.name}</h1>
          <div className="text-secondary small d-flex flex-wrap gap-3">
            <span><i className="fa-solid fa-chalkboard-user me-1" aria-hidden="true"></i>{data.teacher.name}</span>
            <span><i className="fa-solid fa-user-group me-1" aria-hidden="true"></i>{t('st.memberCount', { count: data.memberCount })}</span>
            <span>{lessonTypeLabel(data, t)}</span>
          </div>
        </div>
        {data.teacherConversationId && (
          <Link href={`/messages?c=${data.teacherConversationId}`} className="btn btn-outline-primary btn-sm">
            <i className="fa-solid fa-envelope me-1" aria-hidden="true"></i>{t('st.messageTeacher')}
          </Link>
        )}
      </header>

      {incoming.error && <div className="alert alert-danger py-2 small">{incoming.error}</div>}
      {call && call.state !== 'idle' && <ClassCallPanel call={call} variant="student" onAnswer={incoming.answer} onDecline={incoming.decline} onEnd={incoming.end} />}

      <div className="flow-mb-chips mb-3" role="tablist" aria-label={t('st.classSections')}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`flow-mb-chip ${tab === item.id ? 'active' : ''}`}
            onClick={() => openTab(item.id)}
          >
            <i className={`fa-solid ${item.icon} me-1`} aria-hidden="true"></i>
            {t(item.label)}
            {item.id === 'materials' && data.lessons.length > 0 ? ` · ${data.lessons.length}` : ''}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="row g-3">
          <div className="col-lg-7 d-flex flex-column gap-3">
            <section className="flow-card p-4">
              <h2 className="h5 mb-3">{t('st.upcoming')}</h2>
              <UpcomingList items={data.upcoming.slice(0, 6)} timeZone={timeZone} compact emptyText={t('st.noClassLessons')} />
            </section>
            <section className="flow-card p-4">
              <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                <h2 className="h5 mb-0">{t('nav.assignments')}</h2>
                <Link href="/student/assignments" className="small text-decoration-none">{t('dash.allAssignments')}</Link>
              </div>
              {data.assignments.length ? (
                <div className="flow-st-rows">
                  {data.assignments.slice(0, 5).map((item) => <AssignmentRow key={item.id} item={item} timeZone={timeZone} showClass={false} />)}
                </div>
              ) : (
                <div className="text-secondary small">{t('st.noClassAssignments')}</div>
              )}
            </section>
          </div>
          <div className="col-lg-5 d-flex flex-column gap-3">
            <section className="flow-card p-4">
              <h2 className="h5 mb-3">{t('st.aboutClass')}</h2>
              <ul className="flow-st-facts">
                <li><span>{t('st.teacher')}</span><strong>{data.teacher.name}</strong></li>
                <li><span>{t('st.type')}</span><strong>{lessonTypeLabel(data, t)}</strong></li>
                <li><span>{t('st.members')}</span><strong>{data.memberCount}</strong></li>
                <li><span>{t('st.everyWeek')}</span><strong><ClassScheduleSummary pattern={data.pattern} timeZone={timeZone} emptyText={t('st.notSet')} /></strong></li>
                <li><span>{t('nav.materials')}</span><strong>{data.lessons.length}</strong></li>
              </ul>
            </section>
          </div>
        </div>
      )}

      {tab === 'materials' && (
        data.lessons.length ? (
          <div className="row g-3 flow-material-grid">
            {data.lessons.map((item) => <div className="col" key={item.id}><LessonCard item={item} /></div>)}
          </div>
        ) : (
          <EmptyState icon="fa-folder-open" title={t('st.noMaterials')}>{t('st.noMaterialsText')}</EmptyState>
        )
      )}

      {tab === 'people' && (
        <section className="flow-card p-3 p-md-4">
          <h2 className="h6 text-secondary mb-2">{t('st.teacher')}</h2>
          <div className="flow-st-person mb-3">
            <Avatar userId={data.teacher.id} name={data.teacher.name} photo={data.teacher.avatarUrl} className="flow-participant-avatar" />
            <div className="flex-grow-1 fw-semibold">{data.teacher.name}</div>
            {data.teacherConversationId && (
              <Link href={`/messages?c=${data.teacherConversationId}`} className="btn btn-sm btn-outline-primary">{t('st.message')}</Link>
            )}
          </div>
          <h2 className="h6 text-secondary mb-2">{t('nav.students')} · {data.members.length}</h2>
          <div className="d-flex flex-column gap-2">
            {data.members.map((member) => (
              <div className="flow-st-person" key={member.id}>
                <Avatar userId={member.id} name={member.name} photo={member.avatarUrl} className="flow-participant-avatar" />
                <div className="flex-grow-1">{member.name}</div>
                {member.id === user?.id && <span className="flow-badge-soft small">{t('st.you')}</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'chat' && (
        <section className="flow-card overflow-hidden">
          {data.conversationId
            ? <ClassChatPanel conversationId={data.conversationId} title={data.name} />
            : <div className="p-4 text-secondary small">{t('st.chatUnavailable')}</div>}
        </section>
      )}
    </div>
  );
}
