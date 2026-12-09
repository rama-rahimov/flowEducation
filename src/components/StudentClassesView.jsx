'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ConversationList from '@/components/ConversationList';
import MessageThread from '@/components/MessageThread';
import useChatSync from '@/components/useChatSync';
import ChatOptionsMenu from '@/components/ChatOptionsMenu';
import ClassCallPanel from '@/components/ClassCallPanel';
import ClassParticipants from '@/components/ClassParticipants';
import {
  DEMO_CLASSES,
  DEMO_CLASS_MESSAGES,
  isDemoId,
} from '@/lib/demo-data';
import { apiRequest, postJson } from '@/lib/client-api';
import { lessonTypeLabel } from '@/lib/class-utils';

export default function StudentClassesView() {
  const [classes, setClasses] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [call, setCall] = useState(null);
  const [tab, setTab] = useState('participants');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/classes')
      .then((items) => {
        setClasses(Array.isArray(items) && items.length > 0 ? items : DEMO_CLASSES);
      })
      .catch(() => setClasses(DEMO_CLASSES));
  }, []);

  useEffect(() => {
    let active = true;

    async function refreshIncoming() {
      try {
        const incoming = await apiRequest('/api/calls/incoming');
        if (!active) return;
        setCall((current) =>
          current?.state === 'active' && incoming.state === 'calling' ? current : incoming,
        );
      } catch {
        // Keep the previous call state if polling fails.
      }
    }

    refreshIncoming();
    const timer = setInterval(refreshIncoming, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const selected = classes.find((item) => item.id === selectedId);
  const chat = useChatSync({ conversationId: selected?.conversationId, setMessages, kind: 'group' });

  useEffect(() => {
    let active = true;

    async function loadMessages() {
      if (!selected?.conversationId) {
        setMessages([]);
        return;
      }

      try {
        if (isDemoId(selected.conversationId)) {
          setMessages(DEMO_CLASS_MESSAGES[selected.conversationId] ?? []);
          return;
        }

        const data = await apiRequest(`/api/conversations/${selected.conversationId}/messages`);
        if (active) setMessages(Array.isArray(data) ? data : data.messages ?? []);
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    }

    loadMessages();
    return () => {
      active = false;
    };
  }, [selected?.conversationId]);

  function selectClass(id) {
    setSelectedId(id);
    setTab('participants');
    setDraft('');
    setError('');
  }

  async function answerCall() {
    if (!call?.id) return;

    try {
      setCall(await postJson(`/api/calls/${call.id}/answer`));
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function declineCall() {
    if (!call?.id) return;

    try {
      await postJson(`/api/calls/${call.id}/decline`);
      setCall({ ...call, state: 'ended' });
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function endCall() {
    if (!call?.id) {
      setCall(null);
      return;
    }

    try {
      await postJson(`/api/calls/${call.id}/end`);
      setCall(null);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function sendVoice(attachment) {
    const conversationId = selected?.conversationId;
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

  async function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !selected?.conversationId) return;

    if (isDemoId(selected.conversationId)) {
      setMessages((current) => [
        ...current,
        {
          id: `local-${Date.now()}`,
          body: text,
          senderName: 'You',
          time: new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          isOwn: true,
        },
      ]);
      setDraft('');
      return;
    }

    setDraft('');
    try {
      await chat.send({ body: text });
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">Classes</h1>
        <Link href="/messages" className="btn btn-outline-primary btn-sm">
          Teacher messages
        </Link>
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <ClassCallPanel
        call={call}
        variant="student"
        onAnswer={answerCall}
        onDecline={declineCall}
        onEnd={endCall}
      />

      <div className="flow-card">
        <div className={`row g-0 flow-split ${selected ? 'is-detail-open' : ''}`} style={{ minHeight: '520px' }}>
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
                <div className="p-3 border-bottom d-flex align-items-center gap-3">
                  <button type="button" className="btn btn-sm btn-outline-secondary d-md-none flow-split-back" onClick={() => setSelectedId(null)} aria-label="Back to classes">
                    <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                  </button>
                  <div className="flow-min-0">
                    <h2 className="h6 mb-0">{selected.name ?? selected.title}</h2>
                    <div className="text-secondary small">
                      {lessonTypeLabel(selected)}
                      {selected.meta ? ` · ${selected.meta}` : ''}
                    </div>
                  </div>
                </div>

                <div className="d-flex gap-2 px-3 pt-3 border-bottom">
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
                  {tab === 'chat' && (
                    <div className="ms-auto pb-2">
                      <ChatOptionsMenu chat={chat} />
                    </div>
                  )}
                </div>

                {tab === 'participants' ? (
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
                    placeholder={`Message ${selected.name ?? selected.title}`}
                    emptyLabel="No messages in this class yet."
                    onSendVoice={sendVoice}
                    chat={chat}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
