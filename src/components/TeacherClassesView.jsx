'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import ConversationList from '@/components/ConversationList';
import MessageThread from '@/components/MessageThread';
import useChatSync from '@/components/useChatSync';
import ChatOptionsMenu from '@/components/ChatOptionsMenu';
import ClassCallPanel from '@/components/ClassCallPanel';
import ClassParticipants from '@/components/ClassParticipants';
import ClassForm from '@/components/ClassForm';
import ClassMaterialsModal from '@/components/ClassMaterialsModal';
import ModalShell from '@/components/ModalShell';
import CallMenu from '@/components/CallMenu';
import { apiRequest, postJson } from '@/lib/client-api';
import { lessonTypeLabel } from '@/lib/class-utils';
import { listClassMaterials } from '@/lib/materials';
import TeacherAssignmentsPanel from '@/components/teacher/TeacherAssignmentsPanel';
import { EmptyState } from '@/components/student/StudentUi';
import { useI18n } from '@/components/I18nProvider';

export default function TeacherClassesView({ initialClassId }) {
  const { t } = useI18n();
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [call, setCall] = useState(null);
  const [tab, setTab] = useState('participants');
  const [error, setError] = useState('');
  const [showMaterials, setShowMaterials] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [materialCount, setMaterialCount] = useState(0);
  const [loading, setLoading] = useState(true);
  // Ids of the selected class's students who have the app open (null = unknown yet).
  const [onlineIds, setOnlineIds] = useState(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const [classResult, studentResult] = await Promise.allSettled([
        apiRequest('/api/classes'),
        apiRequest('/api/classes/students'),
      ]);

      if (!active) return;

      if (studentResult.status === 'fulfilled' && Array.isArray(studentResult.value)) {
        setStudents(studentResult.value);
      }

      if (classResult.status === 'fulfilled' && Array.isArray(classResult.value)) {
        setClasses(classResult.value);
        const preferred = classResult.value.find((item) => item.id === initialClassId);
        setSelectedId(preferred?.id ?? null);
      } else {
        setClasses([]);
        setSelectedId(null);
        setError(t('tch.classesLoadFailed'));
      }
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [initialClassId]);

  const selected = classes.find((item) => item.id === selectedId);
  const chat = useChatSync({
    conversationId: selectedId ? selected?.conversationId ?? selectedId : null,
    setMessages,
    kind: 'group',
  });

  useEffect(() => {
    if (!selectedId) {
      setMaterialCount(0);
      return;
    }

    let active = true;
    listClassMaterials(selectedId)
      .then((items) => active && setMaterialCount(Array.isArray(items) ? items.length : 0))
      .catch(() => active && setMaterialCount(0));
    return () => {
      active = false;
    };
  }, [selectedId]);

  function selectClass(id) {
    setSelectedId(id);
    setTab('participants');
    setDraft('');
    setError('');
    setShowMaterials(false);
    setShowEdit(false);
  }

  useEffect(() => {
    let active = true;

    async function loadMessages() {
      if (!selectedId) {
        setMessages([]);
        return;
      }

      try {
        const conversationId = selected?.conversationId ?? selectedId;
        const data = await apiRequest(`/api/conversations/${conversationId}/messages`);
        if (active) setMessages(Array.isArray(data) ? data : data.messages ?? []);
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    }

    loadMessages();
    return () => {
      active = false;
    };
  }, [selectedId, selected?.conversationId]);

  async function sendVoice(attachment) {
    const conversationId = selected?.conversationId ?? selectedId;
    if (!conversationId) return;


    try {
      await chat.send({ body: '', attachments: [attachment] });
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function sendMessage(event) {
    event.preventDefault();
    if (!draft.trim() || !selectedId) return;

    const body = draft.trim();
    setDraft('');

    const conversationId = selected?.conversationId ?? selectedId;


    chat.send({ body })
      .then(() => setError(''))
      .catch((requestError) => setError(requestError.message));
  }

  useEffect(() => {
    if (!selected) {
      setCall(null);
      return;
    }

    let active = true;
    apiRequest(`/api/classes/${selected.id}/call`)
      .then((data) => {
        if (active) setCall(data.state === 'idle' ? null : data);
      })
      .catch(() => {
        if (active) setCall(null);
      });

    return () => {
      active = false;
    };
  }, [selected?.id]);

  // Online status of the participants: refreshed every 15 s while the
  // Participants tab is open, and right away when the page becomes visible.
  const presenceClassId = selected && tab === 'participants' ? selected.id : null;
  useEffect(() => {
    setOnlineIds(null);
    if (!presenceClassId) return undefined;

    let active = true;
    function refresh() {
      if (document.visibilityState === 'hidden') return;
      apiRequest(`/api/classes/${presenceClassId}/presence`)
        .then((data) => {
          if (active) setOnlineIds(Array.isArray(data?.online) ? data.online : []);
        })
        .catch(() => {});
    }

    refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [presenceClassId]);

  function startCall(kind) {
    if (!selected) return;

    postJson(`/api/classes/${selected.id}/call/start`, { kind })
      .then((data) => setCall({ ...data, callKind: kind }))
      .catch((requestError) => setError(requestError.message));
  }

  async function endCall() {
    const id = call?.id;
    setCall(null);

    if (!id) return;

    try {
      await postJson(`/api/calls/${id}/end`);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function handleClassSaved(summary) {
    if (!summary) return;

    setClasses((current) =>
      current.map((item) => (item.id === summary.id ? { ...item, ...summary } : item)),
    );

    setShowEdit(false);
  }

  return (
    <div className="flow-card overflow-hidden">
      {error && <div className="alert alert-danger m-3 mb-0">{error}</div>}

      <div className={`row g-0 flow-split ${selected ? 'is-detail-open flow-class-open' : ''}`} style={{ minHeight: '540px' }}>
        <ConversationList
          items={classes}
          selectedId={selectedId}
          onSelect={selectClass}
          searchPlaceholder={t('tch.searchClasses')}
          emptyText={loading ? t('common.loading') : t('tch.noClassesYet')}
        />

        <div className="col-md-8 d-flex flex-column flow-split-detail">
          {!selected ? (
            <div className="p-4 flex-grow-1 d-flex align-items-center justify-content-center">
              {loading ? (
                <span className="text-secondary">{t('common.loading')}</span>
              ) : classes.length === 0 ? (
                <EmptyState
                  icon="fa-users"
                  title={t('tch.noClassesTitle')}
                  action={<Link href="/teacher/create-class" className="btn btn-primary btn-sm">{t('tch.createClass')}</Link>}
                >
                  {t('tch.noClassesText')}
                </EmptyState>
              ) : (
                <EmptyState icon="fa-hand-pointer" title={t('tch.selectClass')}>
                  {t('tch.selectClassText')}
                </EmptyState>
              )}
            </div>
          ) : (
            <>
              <div className="p-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div className="d-flex align-items-center gap-3 flow-min-0">
                  <button type="button" className="btn btn-sm btn-outline-secondary d-md-none flow-split-back" onClick={() => setSelectedId(null)} aria-label={t('tch.backToClasses')}>
                    <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                  </button>
                  {selected.image && (
                    <img
                      src={selected.image}
                      alt=""
                      className="flow-class-header-photo"
                    />
                  )}
                  <div>
                    <div className="fw-semibold">{selected.name ?? selected.title}</div>
                    <div className="small text-secondary">
                      {[lessonTypeLabel(selected, t), selected.meta].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                </div>
                <CallMenu onStart={startCall} disabled={call?.state === 'calling'} />
              </div>
              <ClassCallPanel call={call} variant="teacher" onEnd={endCall} />

              <div className="d-flex flex-wrap gap-2 px-3 pt-3 pb-2 border-bottom align-items-center flow-class-tabs">
                <button
                  type="button"
                  className={`btn btn-sm ${tab === 'participants' ? 'btn-primary' : 'btn-outline-primary'}`}
                  onClick={() => setTab('participants')}
                >
                  {t('tch.participants')}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${tab === 'chat' ? 'btn-primary' : 'btn-outline-primary'}`}
                  onClick={() => setTab('chat')}
                >
                  {t('nav.messages')}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${tab === 'assignments' ? 'btn-primary' : 'btn-outline-primary'}`}
                  onClick={() => setTab('assignments')}
                >
                  {t('nav.assignments')}
                </button>
                <div className="ms-auto d-flex gap-2">
                  {tab === 'chat' && <ChatOptionsMenu chat={chat} />}
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowMaterials(true)}
                  >
                    <i className="fa-solid fa-folder-open me-1" aria-hidden="true"></i>
                    {t('nav.materials')}
                    {materialCount > 0 && (
                      <span className="flow-count-badge ms-1">{materialCount}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowEdit(true)}
                  >
                    <i className="fa-solid fa-pen me-1" aria-hidden="true"></i>
                    {t('common.edit')}
                  </button>
                </div>
              </div>

              {tab === 'assignments' ? (
                <TeacherAssignmentsPanel classItem={selected} />
              ) : tab === 'participants' ? (
                <ClassParticipants
                  members={selected.members ?? []}
                  onlineIds={onlineIds}
                />
              ) : (
                <MessageThread
                  messages={messages}
                  draft={draft}
                  onDraftChange={setDraft}
                  onSend={sendMessage}
                  placeholder={t('tch.writeToClass')}
                  onSendVoice={sendVoice}
                  chat={chat}
                />
              )}
            </>
          )}
        </div>
      </div>

      {showMaterials && selected && (
        <ClassMaterialsModal
          classItem={selected}
          onClose={() => setShowMaterials(false)}
          onSaved={(items) => setMaterialCount(items.length)}
        />
      )}

      {showEdit && selected && (
        <ModalShell title={t('tch.editClass')} onClose={() => setShowEdit(false)} wide>
          <ClassForm
            mode="edit"
            initial={selected}
            students={students}
            existingClasses={classes}
            onCancel={() => setShowEdit(false)}
            onSuccess={handleClassSaved}
          />
        </ModalShell>
      )}
    </div>
  );
}
