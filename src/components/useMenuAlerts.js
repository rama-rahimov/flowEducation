'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { acquireChatSocket, isConversationOpen, releaseChatSocket } from '@/lib/chat-socket';
import { claimChime, messageSoundOn, playChime, unlockChimeOnGesture } from '@/lib/chime';
import { registerNotificationWorker, showNotification } from '@/lib/notify';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/components/I18nProvider';

const TITLE_COUNT = /^\(\d+\+?\) /;

/**
 * Menu badges and new-message alerts for students and teachers: unread
 * messages (live through the chat socket), the count in the tab title, and
 * for students the assignments that still need work.
 *
 * A new message plays a sound (on by default, can be turned off in Settings)
 * unless that very chat is open in a visible tab. Browser notifications follow
 * the same rule when the user turned them on.
 */
export default function useMenuAlerts(user) {
  const { t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;
  const role = Number(user?.role);
  const enabled = role === 1 || role === 2;
  const isStudent = role === 1;
  const pathname = usePathname();
  // Private chats (Messages) and class chats (classes page) are counted apart.
  const [unread, setUnread] = useState({ direct: 0, group: 0 });
  const [openAssignments, setOpenAssignments] = useState(0);
  const prefsRef = useRef(user?.preferences ?? {});

  useEffect(() => {
    prefsRef.current = user?.preferences ?? {};
  }, [user?.preferences]);

  const refreshUnread = useCallback(() => {
    if (!enabled) return;
    apiRequest('/api/conversations/unread')
      .then((data) => setUnread({ direct: Number(data?.direct) || 0, group: Number(data?.group) || 0 }))
      .catch(() => {});
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    refreshUnread();
    const timer = window.setInterval(refreshUnread, 60000);
    const onChanged = () => refreshUnread();
    const onSettings = (event) => {
      if (event.detail?.preferences) prefsRef.current = event.detail.preferences;
    };
    window.addEventListener('flowedu-unread-changed', onChanged);
    window.addEventListener('flowedu-preferences-changed', onSettings);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('flowedu-unread-changed', onChanged);
      window.removeEventListener('flowedu-preferences-changed', onSettings);
    };
  }, [enabled, refreshUnread]);

  useEffect(() => {
    if (!enabled) return undefined;
    unlockChimeOnGesture();
    registerNotificationWorker();
    const socket = acquireChatSocket();
    if (!socket) return undefined;

    function onNew(payload) {
      const message = payload?.message;
      if (!message || message.isOwn) return;
      // Let the open chat mark it read first, then count.
      window.setTimeout(refreshUnread, 1200);

      const watching = !document.hidden && isConversationOpen(payload.conversationId);
      if (watching) return;
      const prefs = prefsRef.current ?? {};
      if (messageSoundOn(prefs) && claimChime(message.id)) playChime();
      if (prefs.notifications?.browser) {
        const tr = tRef.current;
        const text = message.body || (message.attachments?.length ? tr('notif.attachment') : tr('notif.newMessage'));
        showNotification(message.senderName || tr('notif.newMessage'), {
          body: text.slice(0, 140),
          tag: `flowedu-${payload.conversationId}`,
          url: `/messages?c=${payload.conversationId}`,
        });
      }
    }

    socket.on('message:new', onNew);
    socket.on('message:deleted', refreshUnread);
    socket.on('conversation:cleared', refreshUnread);
    return () => {
      socket.off('message:new', onNew);
      socket.off('message:deleted', refreshUnread);
      socket.off('conversation:cleared', refreshUnread);
      releaseChatSocket();
    };
  }, [enabled, refreshUnread]);

  useEffect(() => {
    if (!isStudent) return;
    apiRequest('/api/student/assignments')
      .then((items) => {
        const list = Array.isArray(items) ? items : [];
        setOpenAssignments(list.filter((item) => ['not_started', 'in_progress', 'overdue'].includes(item.state)).length);
      })
      .catch(() => {});
  }, [isStudent, pathname]);

  // "(3) FlowEdu": unread messages in the tab title, visible from other tabs.
  const total = unread.direct + unread.group;
  useEffect(() => {
    if (!enabled) return undefined;
    // After navigation Next sets the page title; apply the count on top of it.
    const timer = window.setTimeout(() => {
      const base = document.title.replace(TITLE_COUNT, '');
      document.title = total > 0 ? `(${total > 99 ? '99+' : total}) ${base}` : base;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [enabled, total, pathname]);

  if (!enabled) return {};
  return isStudent
    ? { '/messages': unread.direct, '/student/classes': unread.group, '/student/assignments': openAssignments }
    : { '/messages': unread.direct, '/teacher/classes': unread.group };
}
