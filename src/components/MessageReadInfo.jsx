'use client';

import { useCallback, useEffect, useState } from 'react';
import Avatar from '@/components/Avatar';
import ModalShell from '@/components/ModalShell';
import { acquireChatSocket, releaseChatSocket } from '@/lib/chat-socket';
import { apiRequest } from '@/lib/client-api';
import { intlLocale } from '@/lib/i18n/config';
import { useI18n } from '@/components/I18nProvider';

function formatReadAt(value, t) {
  if (!value) return '';
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(intlLocale(t.locale), sameDay
    ? { hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function preview(message, t) {
  if (message.body) return message.body;
  const first = message.attachments?.[0];
  if (!first) return t('msg.message');
  if (first.kind === 'audio' || first.mimeType?.startsWith('audio/')) return t('msg.voice');
  if (first.mimeType?.startsWith('image/')) return t('msg.photo');
  return first.name ?? t('mat.type.file');
}

/** "Message info": who has read the sender's message and who has not yet. */
export default function MessageReadInfo({ conversationId, message, onClose }) {
  const { t } = useI18n();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiRequest(`/api/conversations/${conversationId}/messages/${message.id}/reads`);
      setInfo(data);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [conversationId, message.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh while open when someone reads this message.
  useEffect(() => {
    const socket = acquireChatSocket();
    if (!socket) return undefined;
    function onStatus(payload) {
      if (payload?.conversationId !== conversationId) return;
      if ((payload.updates ?? []).some((update) => update.id === message.id)) load();
    }
    socket.on('message:status', onStatus);
    socket.on('chat:ready', load);
    return () => {
      socket.off('message:status', onStatus);
      socket.off('chat:ready', load);
      releaseChatSocket();
    };
  }, [conversationId, message.id, load]);

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const total = info ? info.read.length + info.unread.length : 0;

  return (
    <ModalShell title={t('msg.infoHint')} onClose={onClose}>
      <div className="p-4 flow-read-info">
        <div className="flow-read-info-message">
          <div className="flow-read-info-text">{preview(message, t)}</div>
          <div className="small text-secondary mt-1">{t('msg.sentAt', { time: formatReadAt(message.createdAt, t) || message.time })}</div>
        </div>

        {error && <div className="alert alert-danger py-2 small mt-3 mb-0">{error}</div>}

        {!info && !error && (
          <div className="text-secondary small mt-3">
            <i className="fa-solid fa-spinner fa-spin me-2" aria-hidden="true"></i>Loading...
          </div>
        )}

        {info && (
          <>
            <div className="flow-read-info-heading">
              <i className="fa-solid fa-check-double text-primary" aria-hidden="true"></i>
              <span>{t('msg.readByLabel')}</span>
              <span className="flow-read-info-count">{info.read.length} of {total}</span>
            </div>
            {info.read.length === 0 ? (
              <div className="text-secondary small">{t('msg.nobodyRead')}</div>
            ) : (
              <ul className="flow-read-info-list">
                {info.read.map((person) => (
                  <li key={person.userId}>
                    <Avatar userId={person.userId} name={person.name} className="flow-read-info-avatar" />
                    <span className="flow-read-info-name">{person.name}</span>
                    <span className="flow-read-info-time">{formatReadAt(person.readAt, t)}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flow-read-info-heading">
              <i className="fa-solid fa-check text-secondary" aria-hidden="true"></i>
              <span>{t('msg.notReadYet')}</span>
              <span className="flow-read-info-count">{info.unread.length}</span>
            </div>
            {info.unread.length === 0 ? (
              <div className="text-secondary small">{t('msg.everyoneRead')}</div>
            ) : (
              <ul className="flow-read-info-list">
                {info.unread.map((person) => (
                  <li key={person.userId}>
                    <Avatar userId={person.userId} name={person.name} className="flow-read-info-avatar" />
                    <span className="flow-read-info-name">{person.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </ModalShell>
  );
}
