'use client';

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
import {
  DEMO_CLASSES,
  DEMO_CLASS_MESSAGES,
  isDemoId,
} from '@/lib/demo-data';
import { apiRequest, postJson } from '@/lib/client-api';
import { lessonTypeLabel } from '@/lib/class-utils';
import { listClassMaterials } from '@/lib/materials';
import TeacherAssignmentsPanel from '@/components/teacher/TeacherAssignmentsPanel';

const DEMO_STUDENTS = [
  { id: 'demo-student-anna', name: 'Anna Koval', email: 'anna@example.com' },
  { id: 'demo-student-mark', name: 'Mark Turner', email: 'mark@example.com' },
];

const OVERRIDES_KEY = 'flowedu_class_overrides';

function readOverrides() {
  try {
    const saved = localStorage.getItem(OVERRIDES_KEY);
    const parsed = saved ? JSON.parse(saved) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function applyOverrides(items) {
  const overrides = readOverrides();
  return items.map((item) => ({ ...item, ...(overrides[item.id] ?? {}) }));
}

export default function TeacherClassesView({ initialClassId }) {
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState(DEMO_STUDENTS);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [call, setCall] = useState(null);
  const [tab, setTab] = useState('participants');
  const [error, setError] = useState('');
  const [showMaterials, setShowMaterials] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [materialCount, setMaterialCount] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      const [classResult, studentResult] = await Promise.allSettled([
        apiRequest('/api/classes'),
        apiRequest('/api/classes/students'),
      ]);

      if (!active) return;

      if (studentResult.status === 'fulfilled' && Array.isArray(studentResult.value)) {
        if (studentResult.value.length > 0) setStudents(studentResult.value);
      }

      if (classResult.status === 'fulfilled' && Array.isArray(classResult.value)) {
        const source =
          classResult.value.length > 0
            ? classResult.value
            : applyOverrides(DEMO_CLASSES);
        setClasses(source);
        const preferred = source.find((item) => item.id === initialClassId);
        setSelectedId(preferred?.id ?? null);
        return;
      }

      const source = applyOverrides(DEMO_CLASSES);
      setClasses(source);
      setSelectedId(null);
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

    if (!isDemoId(selectedId)) {
      let active = true;
      listClassMaterials(selectedId)
        .then((items) => active && setMaterialCount(Array.isArray(items) ? items.length : 0))
        .catch(() => active && setMaterialCount(0));
      return () => {
        active = false;
      };
    }

    try {
      const saved = localStorage.getItem(`flowedu_class_materials_${selectedId}`);
      const parsed = saved ? JSON.parse(saved) : [];
      setMaterialCount(Array.isArray(parsed) ? parsed.length : 0);
    } catch {
      setMaterialCount(0);
    }
    return undefined;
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

        if (isDemoId(conversationId)) {
          setMessages(DEMO_CLASS_MESSAGES[conversationId] ?? []);
          return;
        }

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

    if (isDemoId(conversationId)) {
      setMessages((current) => [
        ...current,
        {
          id: `local-${Date.now()}`,
          body: '',
          attachments: [attachment],
          senderName: 'You',
          time: new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          isOwn: true,
        },
      ]);
      return;
    }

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

    if (isDemoId(conversationId)) {
      setMessages((current) => [
        ...current,
        {
          id: `local-${Date.now()}`,
          body,
          senderName: 'You',
          time: new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          isOwn: true,
        },
      ]);
      return;
    }

    chat.send({ body })
      .then(() => setError(''))
      .catch((requestError) => setError(requestError.message));
  }

  useEffect(() => {
    if (!selected || isDemoId(selected.id)) {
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

  function startCall(kind) {
    if (!selected || isDemoId(selected.id)) {
      setCall({
        state: 'calling',
        mode: 'preview',
        className: selected?.name ?? selected?.title,
        note: 'Preview mode · LiveKit disabled',
        callKind: kind,
      });
      return;
    }

    postJson(`/api/classes/${selected.id}/call/start`, { kind })
      .then((data) => setCall({ ...data, callKind: kind }))
      .catch((requestError) => setError(requestError.message));
  }

  async function endCall() {
    const id = call?.id;
    setCall(null);

    if (!id || isDemoId(id)) return;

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

    if (isDemoId(summary.id)) {
      const overrides = readOverrides();
      overrides[summary.id] = summary;
      localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
    }

    setShowEdit(false);
  }

  return (
    <div className="flow-card overflow-hidden">
      {error && <div className="alert alert-danger m-3 mb-0">{error}</div>}

      <div className={`row g-0 flow-split ${selected ? 'is-detail-open' : ''}`} style={{ minHeight: '540px' }}>
        <ConversationList
          items={classes}
          selectedId={selectedId}
          onSelect={selectClass}
          searchPlaceholder="Search classes"
        />

        <div className="col-md-8 d-flex flex-column flow-split-detail">
          {!selected ? (
            <div className="p-5 text-center text-secondary flex-grow-1 d-flex align-items-center justify-content-center">
              Nothing here yet.
            </div>
          ) : (
            <>
              <div className="p-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div className="d-flex align-items-center gap-3 flow-min-0">
                  <button type="button" className="btn btn-sm btn-outline-secondary d-md-none flow-split-back" onClick={() => setSelectedId(null)} aria-label="Back to classes">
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
                      {[lessonTypeLabel(selected), selected.meta].filter(Boolean).join(' · ')}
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
                  Participants
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${tab === 'chat' ? 'btn-primary' : 'btn-outline-primary'}`}
                  onClick={() => setTab('chat')}
                >
                  Messages
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${tab === 'assignments' ? 'btn-primary' : 'btn-outline-primary'}`}
                  onClick={() => setTab('assignments')}
                >
                  Assignments
                </button>
                <div className="ms-auto d-flex gap-2">
                  {tab === 'chat' && <ChatOptionsMenu chat={chat} />}
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowMaterials(true)}
                  >
                    <i className="fa-solid fa-folder-open me-1" aria-hidden="true"></i>
                    Materials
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
                    Edit
                  </button>
                </div>
              </div>

              {tab === 'assignments' ? (
                <TeacherAssignmentsPanel classItem={selected} />
              ) : tab === 'participants' ? (
                <ClassParticipants
                  members={selected.members ?? []}
                  onlineMembers={selected.onlineMembers ?? []}
                />
              ) : (
                <MessageThread
                  messages={messages}
                  draft={draft}
                  onDraftChange={setDraft}
                  onSend={sendMessage}
                  placeholder="Write to the class"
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
        <ModalShell title="Edit class" onClose={() => setShowEdit(false)} wide>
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
