'use client';

import { useEffect, useState } from 'react';
import MessageThread from '@/components/MessageThread';
import useChatSync from '@/components/useChatSync';
import ChatOptionsMenu from '@/components/ChatOptionsMenu';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/components/I18nProvider';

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

export default function SupportChatWidget({ user }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [large, setLarge] = useState(false);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [error, setError] = useState('');
  const chat = useChatSync({ conversationId: conversation?.id, setMessages, kind: 'direct', enabled: user?.role !== 3, onScreen: open });

  useEffect(() => {
    if (!open || user?.role === 3) return;
    apiRequest('/api/conversations/support')
      .then(async (conv) => {
        setConversation(conv);
        const data = await apiRequest(`/api/conversations/${conv.id}/messages`);
        setMessages(Array.isArray(data) ? data : data.messages ?? []);
      })
      .catch((e) => setError(e.message));
  }, [open, user?.role]);

  if (user?.role === 3) return null;

  async function handleAttachFiles(files) {
    const mapped = await Promise.all(files.map(fileToAttachment));
    setPendingAttachments((current) => [...current, ...mapped]);
  }

  async function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if ((!text && pendingAttachments.length === 0) || !conversation) return;
    const attachments = pendingAttachments.map(({ kind, name, mimeType, dataUrl }) => ({ kind, name, mimeType, dataUrl }));
    setDraft('');
    setPendingAttachments([]);
    try {
      await chat.send({ body: text, attachments });
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="flow-support-widget">
      {open && (
        <div className={`flow-support-panel ${large ? 'large' : ''}`} role="dialog" aria-label={t('support.dialog')}>
          <div className="flow-support-header">
            <div>
              <div className="fw-semibold">{t('support.title')}</div>
              <div className="small text-secondary">{t('support.subtitle')}</div>
            </div>
            <div className="d-flex gap-2">
              <ChatOptionsMenu chat={chat} />
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setLarge((v) => !v)} aria-label={large ? t('support.smaller') : t('support.larger')} title={large ? t('support.smaller') : t('support.larger')}>
                <i className={`fa-solid ${large ? 'fa-down-left-and-up-right-to-center' : 'fa-up-right-and-down-left-from-center'}`} aria-hidden="true"></i>
              </button>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setOpen(false)} aria-label={t('support.close')}>
                <i className="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            </div>
          </div>
          {error && <div className="alert alert-danger py-2 small m-3 mb-0">{error}</div>}
          <div className="flow-support-body">
            <MessageThread
              messages={messages}
              draft={draft}
              onDraftChange={setDraft}
              onSend={sendMessage}
              placeholder={t('support.write')}
              pendingAttachments={pendingAttachments}
              onAttachFiles={handleAttachFiles}
              onRemoveAttachment={(id) => setPendingAttachments((c) => c.filter((a) => a.id !== id))}
              allowAudio={false}
              chat={chat}
            />
          </div>
        </div>
      )}

      <button type="button" className="flow-support-fab" onClick={() => setOpen((v) => !v)} aria-label={open ? t('support.closeFab') : t('support.open')}>
        <i className={`fa-solid ${open ? 'fa-xmark' : 'fa-comments'}`} aria-hidden="true"></i>
        {!open && <span className="flow-support-dot" aria-hidden="true"></span>}
      </button>
    </div>
  );
}
