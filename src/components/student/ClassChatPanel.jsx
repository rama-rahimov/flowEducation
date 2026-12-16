'use client';

import { useEffect, useState } from 'react';
import MessageThread from '@/components/MessageThread';
import ChatOptionsMenu from '@/components/ChatOptionsMenu';
import useChatSync from '@/components/useChatSync';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/components/I18nProvider';

/** The group chat of a class, on the existing chat components. */
export default function ClassChatPanel({ conversationId, title }) {
  const { t } = useI18n();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const chat = useChatSync({ conversationId, setMessages, kind: 'group' });

  useEffect(() => {
    let active = true;
    if (!conversationId) return undefined;
    apiRequest(`/api/conversations/${conversationId}/messages`)
      .then((data) => {
        if (active) setMessages(Array.isArray(data) ? data : data.messages ?? []);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      });
    return () => {
      active = false;
    };
  }, [conversationId]);

  async function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !conversationId) return;
    setDraft('');
    try {
      await chat.send({ body: text });
      setError('');
    } catch (sendError) {
      setError(sendError.message);
    }
  }

  async function sendVoice(attachment) {
    try {
      await chat.send({ body: '', attachments: [attachment] });
      setError('');
    } catch (sendError) {
      setError(sendError.message);
    }
  }

  return (
    <div className="d-flex flex-column flow-st-chat">
      <div className="d-flex align-items-center justify-content-between gap-2 px-3 py-2 border-bottom">
        <div className="small text-secondary">{t('st.classChatHint', { title })}</div>
        <ChatOptionsMenu chat={chat} />
      </div>
      {error && <div className="alert alert-danger py-2 small m-3 mb-0">{error}</div>}
      <MessageThread
        messages={messages}
        draft={draft}
        onDraftChange={setDraft}
        onSend={sendMessage}
        placeholder={t('st.messageTo', { title })}
        emptyLabel={t('st.classChatEmpty')}
        onSendVoice={sendVoice}
        chat={chat}
      />
    </div>
  );
}
