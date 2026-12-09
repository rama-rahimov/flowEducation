'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { acquireChatSocket, releaseChatSocket } from '@/lib/chat-socket';
import { apiRequest } from '@/lib/client-api';

/** A short, soft two-tone chime made with Web Audio (no sound files needed). */
export function playChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext();
    [880, 1320].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + index * 0.12;
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.26);
    });
    window.setTimeout(() => context.close().catch(() => {}), 800);
  } catch {
    // Sound is optional.
  }
}

/**
 * Menu badges and new-message alerts for the Student Cabinet: unread messages
 * (live through the chat socket) and assignments that still need work. Browser
 * notifications and the sound follow the student's Settings.
 */
export default function useStudentAlerts(user) {
  const enabled = Number(user?.role) === 1;
  const pathname = usePathname();
  // Private chats with teachers (Messages) and class chats (My Classes) are counted apart.
  const [unread, setUnread] = useState({ direct: 0, group: 0 });
  const [openAssignments, setOpenAssignments] = useState(0);
  const prefsRef = useRef(user?.preferences ?? {});
  const pathRef = useRef(pathname);

  useEffect(() => {
    prefsRef.current = user?.preferences ?? {};
  }, [user?.preferences]);

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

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
    const socket = acquireChatSocket();
    if (!socket) return undefined;

    function onNew(payload) {
      const message = payload?.message;
      if (!message || message.isOwn) return;
      // Let the open chat mark it read first, then count.
      window.setTimeout(refreshUnread, 1200);

      const prefs = prefsRef.current?.notifications ?? {};
      const onMessages = pathRef.current?.startsWith('/messages') || pathRef.current?.startsWith('/student/classes/');
      const inBackground = document.hidden || !onMessages;
      if (!inBackground) return;
      if (prefs.sound) playChime();
      if (prefs.browser && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const text = message.body || (message.attachments?.length ? 'Sent an attachment' : 'New message');
        try {
          const notice = new Notification(message.senderName || 'New message', {
            body: text.slice(0, 140),
            tag: `flowedu-${payload.conversationId}`,
          });
          notice.onclick = () => {
            window.focus();
            window.location.href = '/messages';
          };
        } catch {
          // Some browsers allow notifications only from a service worker.
        }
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
    if (!enabled) return;
    apiRequest('/api/student/assignments')
      .then((items) => {
        const list = Array.isArray(items) ? items : [];
        setOpenAssignments(list.filter((item) => ['not_started', 'in_progress', 'overdue'].includes(item.state)).length);
      })
      .catch(() => {});
  }, [enabled, pathname]);

  return enabled
    ? { '/messages': unread.direct, '/student/classes': unread.group, '/student/assignments': openAssignments }
    : {};
}
