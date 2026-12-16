'use client';

import { useEffect, useState } from 'react';
import ConversationList from '@/components/ConversationList';
import Avatar from '@/components/Avatar';
import MessageThread from '@/components/MessageThread';
import useChatSync from '@/components/useChatSync';
import ChatOptionsMenu from '@/components/ChatOptionsMenu';
import { EmptyState } from '@/components/student/StudentUi';
import { useI18n } from '@/components/I18nProvider';
import { apiRequest } from '@/lib/client-api';
import { acquireChatSocket, releaseChatSocket } from '@/lib/chat-socket';

function fileToAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        kind: file.type.startsWith('audio/') ? 'audio' : 'file',
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataUrl: String(reader.result ?? ''),
      });
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Private chats. Class chats are opened from the class itself.
 * A `?c=<conversationId>` link opens that chat first.
 */
export default function ChatView() {
  const { t } = useI18n();
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [error, setError] = useState('');
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const chat = useChatSync({ conversationId: selectedId, setMessages, kind: 'direct' });

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('c');
    apiRequest('/api/conversations')
      .then((items) => {
        const list = (Array.isArray(items) ? items : []).filter((item) => item.type === 'direct');
        // Latest conversation first.
        list.sort((a, b) => String(b.lastMessage?.createdAt ?? '').localeCompare(String(a.lastMessage?.createdAt ?? '')));
        setConversations(list);
        // Nothing is opened by default: only a chat asked for in the link (?c=id).
        const initial = wanted ? list.find((item) => item.id === wanted) : null;
        setSelectedId(initial?.id ?? null);
        if (initial) setMobileThreadOpen(true);
      })
      .catch(() => {
        setConversations([]);
        setSelectedId(null);
        setError(t('chat.loadFailed'));
      })
      .finally(() => setLoading(false));
  }, []);

  // Unread counters in the list follow reads (this tab) and new messages.
  useEffect(() => {
    let timer = null;
    function refreshCounts() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        apiRequest('/api/conversations')
          .then((items) => {
            const byId = new Map((Array.isArray(items) ? items : []).map((item) => [item.id, item]));
            setConversations((current) => current.map((item) => (byId.has(item.id)
              ? { ...item, unreadCount: byId.get(item.id).unreadCount ?? 0, lastMessage: byId.get(item.id).lastMessage ?? item.lastMessage }
              : item)));
          })
          .catch(() => {});
      }, 500);
    }
    window.addEventListener('flowedu-unread-changed', refreshCounts);
    const socket = acquireChatSocket();
    socket?.on('message:new', refreshCounts);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('flowedu-unread-changed', refreshCounts);
      socket?.off('message:new', refreshCounts);
      if (socket) releaseChatSocket();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadMessages() {
      if (!selectedId) { setMessages([]); return; }
      try {
        const data = await apiRequest(`/api/conversations/${selectedId}/messages`);
        if (active) setMessages(Array.isArray(data) ? data : data.messages ?? []);
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    }
    loadMessages();
    return () => { active = false; };
  }, [selectedId]);

  const selected = conversations.find((item) => item.id === selectedId);
  const selectedMember = typeof selected?.members?.[0] === 'object' ? selected.members[0] : null;

  function selectConversation(id) {
    setSelectedId(id);
    setMobileThreadOpen(true);
    setDraft('');
    setPendingAttachments([]);
    setError('');
  }

  async function handleAttachFiles(files) {
    const mapped = await Promise.all(files.map(fileToAttachment));
    setPendingAttachments((current) => [...current, ...mapped]);
  }

  async function sendVoice(attachment) {
    if (!selectedId) return;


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
    if ((!text && pendingAttachments.length === 0) || !selectedId) return;
    const attachments = pendingAttachments.map(({ kind, name, mimeType, dataUrl }) => ({ kind, name, mimeType, dataUrl }));


    // The message shows at once with a "sending" status; on failure it stays
    // in the thread marked "not sent" with a retry action.
    setDraft('');
    setPendingAttachments([]);
    try {
      await chat.send({ body: text, attachments });
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      <div className="flow-card">
        <div className={`row g-0 flow-split ${mobileThreadOpen ? 'is-detail-open' : ''}`} style={{ minHeight: '520px' }}>
          <ConversationList items={conversations} selectedId={selectedId} onSelect={selectConversation} searchPlaceholder={t('chat.search')} emptyText={loading ? t('chat.loading') : t('chat.none')} />
          <div className="col-md-8 d-flex flex-column flow-split-detail">
            {!selected ? (
              <div className="p-4 flex-grow-1 d-flex align-items-center justify-content-center">
                {loading ? (
                  <span className="text-secondary">{t('chat.loading')}</span>
                ) : (
                  <EmptyState icon="fa-comments" title={conversations.length ? t('chat.select') : t('chat.noneTitle')}>
                    {conversations.length
                      ? t('chat.selectHint')
                      : t('chat.noneHint')}
                  </EmptyState>
                )}
              </div>
            ) : (
            <>
            <div className="p-3 border-bottom d-flex align-items-center gap-3">
              <button type="button" className="btn btn-sm btn-outline-secondary d-md-none flow-split-back" onClick={() => setMobileThreadOpen(false)} aria-label={t('chat.back')}>
                <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
              </button>
              {selectedMember && (
                <span className="flow-conversation-avatar flow-chat-header-avatar">
                  <Avatar userId={selectedMember.id} name={selectedMember.name} photo={selectedMember.avatarUrl} />
                </span>
              )}
              <div className="flow-min-0">
                <h2 className="h6 mb-0 text-truncate">{selected?.title ?? t('nav.messages')}</h2>
                {selected?.subtitle && <div className="text-secondary small text-truncate">{selected.subtitle}</div>}
              </div>
              <div className="ms-auto">
                <ChatOptionsMenu chat={chat} />
              </div>
            </div>
            <MessageThread
              messages={messages}
              draft={draft}
              onDraftChange={setDraft}
              onSend={sendMessage}
              placeholder={t('chat.write')}
              pendingAttachments={pendingAttachments}
              onAttachFiles={handleAttachFiles}
              onRemoveAttachment={(id) => setPendingAttachments((c) => c.filter((a) => a.id !== id))}
              onSendVoice={sendVoice}
              reserveCornerSpace
              chat={chat}
            />
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
