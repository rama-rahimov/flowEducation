'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acquireChatSocket, markConversationOpen, releaseChatSocket } from '@/lib/chat-socket';
import { apiRequest, deleteJson, patchJson, postJson } from '@/lib/client-api';

function nowTime() {
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function isLocal(message) {
  return message.status === 'sending' || message.status === 'failed';
}

/** Adds a message or merges it into the copy that is already in the list. */
export function upsertMessage(list, incoming) {
  const index = list.findIndex((message) => message.id === incoming.id);
  if (index === -1) return [...list, incoming];
  const current = list[index];
  const merged = { ...current, ...incoming };
  if (current.isOwn) {
    merged.readCount = Math.max(current.readCount ?? 0, incoming.readCount ?? 0);
    if (current.status === 'read' || incoming.status === 'read') merged.status = 'read';
    merged.readAt = incoming.readAt ?? current.readAt ?? null;
  }
  const next = list.slice();
  next[index] = merged;
  return next;
}

/**
 * Quotes are snapshots of the replied-to message. When that message is
 * edited or deleted, refresh every quote of it that is on screen.
 */
export function refreshQuotes(list, changed) {
  if (!changed?.id || !list.some((message) => message.replyTo?.id === changed.id)) return list;
  return list.map((message) => (message.replyTo?.id === changed.id
    ? {
        ...message,
        replyTo: {
          ...message.replyTo,
          body: changed.deleted ? '' : (changed.body ?? ''),
          deleted: Boolean(changed.deleted),
        },
      }
    : message));
}

/**
 * The socket can deliver our own new message before the POST that sent it
 * returns. Replace the matching "sending" copy so it is not shown twice.
 */
function dropPendingCopy(list, incoming) {
  if (!incoming.isOwn || list.some((message) => message.id === incoming.id)) return list;
  const index = list.findIndex((message) => message.status === 'sending'
    && String(message.id).startsWith('pending-')
    && (message.body ?? '') === (incoming.body ?? '')
    && (message.attachments?.length ?? 0) === (incoming.attachments?.length ?? 0));
  if (index === -1) return list;
  return [...list.slice(0, index), ...list.slice(index + 1)];
}

/**
 * Keeps one chat in sync with the server: live messages and read statuses over
 * the shared Socket.IO connection, a fresh load after every (re)connect,
 * sending with a visible status, and read reports for messages that were
 * actually on screen.
 *
 * Also owns the message actions (edit, delete for me, delete for everyone,
 * clear chat) and the confirmation they need, which MessageThread shows.
 *
 * kind: 'direct' or 'group' (group chats offer "Message info").
 * onScreen: false while the chat is mounted but hidden (a closed widget), so
 * its new messages still play the sound.
 */
export default function useChatSync({ conversationId, setMessages, kind = 'direct', enabled = true, onScreen = true }) {
  const live = Boolean(enabled && conversationId);
  const conversationRef = useRef(conversationId);
  const lastSeenAtRef = useRef(0);
  const seenTimerRef = useRef(null);
  const pendingSeenRef = useRef(null);
  const [confirm, setConfirm] = useState(null);
  // "Reply": the message the next sent message answers (shown above the composer).
  const [replyTo, setReplyTo] = useState(null);
  const replyToRef = useRef(null);
  replyToRef.current = replyTo;
  conversationRef.current = conversationId;

  const reload = useCallback(async () => {
    const requestedFor = conversationRef.current;
    if (!requestedFor) return;
    try {
      const data = await apiRequest(`/api/conversations/${requestedFor}/messages`);
      if (conversationRef.current !== requestedFor) return;
      const list = Array.isArray(data) ? data : data.messages ?? [];
      setMessages((current) => {
        const local = current.filter((message) => isLocal(message) && !list.some((item) => item.id === message.id));
        return [...list, ...local];
      });
    } catch {
      // The open chat keeps what it has; the next reconnect tries again.
    }
  }, [setMessages]);

  useEffect(() => {
    lastSeenAtRef.current = 0;
    pendingSeenRef.current = null;
    window.clearTimeout(seenTimerRef.current);
    setConfirm(null);
    setReplyTo(null);
  }, [conversationId]);

  // While this chat is on screen, its new messages need no sound.
  useEffect(() => (live && onScreen ? markConversationOpen(conversationId) : undefined), [live, onScreen, conversationId]);

  useEffect(() => {
    if (!live) return undefined;
    const socket = acquireChatSocket();
    if (!socket) return undefined;

    function onReady() {
      // Every (re)connect: catch up on anything sent or read while offline.
      reload();
    }
    function onNew(payload) {
      if (payload?.conversationId !== conversationRef.current || !payload.message) return;
      setMessages((current) => upsertMessage(dropPendingCopy(current, payload.message), payload.message));
    }
    function onStatus(payload) {
      if (payload?.conversationId !== conversationRef.current) return;
      const updates = new Map((payload.updates ?? []).map((update) => [update.id, update]));
      setMessages((current) => current.map((message) => (
        updates.has(message.id) ? upsertMessage([message], { ...updates.get(message.id) })[0] : message
      )));
    }

    function onUpdated(payload) {
      if (payload?.conversationId !== conversationRef.current || !payload.message) return;
      // Only replace what is already shown: a message hidden or cleared for
      // this user must not come back because someone edited it.
      setMessages((current) => refreshQuotes(
        current.some((message) => message.id === payload.message.id)
          ? upsertMessage(current, payload.message)
          : current,
        payload.message,
      ));
    }
    function onDeleted(payload) {
      if (payload?.conversationId !== conversationRef.current) return;
      if (payload.scope === 'me') {
        setMessages((current) => current.filter((message) => message.id !== payload.messageId));
        return;
      }
      onUpdated(payload);
    }
    function onCleared(payload) {
      if (payload?.conversationId !== conversationRef.current) return;
      setMessages((current) => current.filter(isLocal));
    }

    socket.on('chat:ready', onReady);
    socket.on('message:new', onNew);
    socket.on('message:status', onStatus);
    socket.on('message:updated', onUpdated);
    socket.on('message:deleted', onDeleted);
    socket.on('conversation:cleared', onCleared);
    return () => {
      socket.off('chat:ready', onReady);
      socket.off('message:new', onNew);
      socket.off('message:status', onStatus);
      socket.off('message:updated', onUpdated);
      socket.off('message:deleted', onDeleted);
      socket.off('conversation:cleared', onCleared);
      releaseChatSocket();
    };
  }, [live, conversationId, reload, setMessages]);

  /** Called by MessageThread with the newest incoming message that is on screen. */
  const markSeen = useCallback((message) => {
    if (!live || !message?.id || message.isOwn || isLocal(message)) return;
    const at = new Date(message.createdAt ?? 0).getTime() || Date.now();
    if (at <= lastSeenAtRef.current) return;
    lastSeenAtRef.current = at;
    pendingSeenRef.current = message.id;
    window.clearTimeout(seenTimerRef.current);
    const target = conversationRef.current;
    seenTimerRef.current = window.setTimeout(() => {
      const messageId = pendingSeenRef.current;
      pendingSeenRef.current = null;
      if (!messageId || conversationRef.current !== target) return;
      postJson(`/api/conversations/${target}/read`, { messageId }).then(() => {
        // Unread badges (menu, chat list) refresh on this event.
        window.dispatchEvent(new CustomEvent('flowedu-unread-changed', { detail: { conversationId: target } }));
      }).catch(() => {
        // Let the next view of this message try again.
        lastSeenAtRef.current = 0;
      });
    }, 400);
  }, [live]);

  /** Sends a message and shows it at once with a "sending" status. */
  const send = useCallback(async ({ body = '', attachments = [], replyTo: replyOverride }) => {
    const target = conversationRef.current;
    // Unless told otherwise, the message answers the one picked with "Reply".
    const quoted = replyOverride === undefined ? replyToRef.current : replyOverride;
    const quote = quoted
      ? {
          id: quoted.id,
          senderId: quoted.senderId ?? null,
          senderName: quoted.senderName,
          body: quoted.body ?? '',
          attachmentKind: quoted.attachmentKind ?? null,
          deleted: Boolean(quoted.deleted),
        }
      : null;
    if (replyOverride === undefined && quoted) setReplyTo(null);
    const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setMessages((current) => [...current, {
      id: tempId,
      body,
      attachments,
      senderName: 'You',
      time: nowTime(),
      createdAt: new Date().toISOString(),
      isOwn: true,
      status: 'sending',
      replyTo: quote,
    }]);
    try {
      const message = await postJson(`/api/conversations/${target}/messages`, {
        body,
        attachments,
        ...(quote ? { replyToId: quote.id } : {}),
      });
      setMessages((current) => (conversationRef.current === target
        ? upsertMessage(current.filter((item) => item.id !== tempId), message)
        : current));
      return message;
    } catch (error) {
      setMessages((current) => current.map((item) => (item.id === tempId ? { ...item, status: 'failed' } : item)));
      throw error;
    }
  }, [setMessages]);

  const discard = useCallback((messageId) => {
    setMessages((current) => current.filter((message) => message.id !== messageId || !isLocal(message)));
  }, [setMessages]);

  const retry = useCallback((message) => {
    discard(message.id);
    return send({ body: message.body ?? '', attachments: message.attachments ?? [], replyTo: message.replyTo ?? null });
  }, [discard, send]);

  /** Edit own message text (the server enforces the 5-minute window). */
  const edit = useCallback(async (message, body) => {
    const target = conversationRef.current;
    const updated = await patchJson(`/api/conversations/${target}/messages/${message.id}`, { body });
    setMessages((current) => (conversationRef.current === target
      ? refreshQuotes(upsertMessage(current, updated), updated)
      : current));
    return updated;
  }, [setMessages]);

  /** Delete for me: hide one message for this user only. */
  const deleteForMe = useCallback(async (message) => {
    const target = conversationRef.current;
    setMessages((current) => current.filter((item) => item.id !== message.id));
    try {
      await postJson(`/api/conversations/${target}/messages/${message.id}/hide`);
    } catch (error) {
      reload();
      throw error;
    }
  }, [setMessages, reload]);

  /** Delete for everyone: the message turns into "Message deleted" for all. */
  const deleteForEveryone = useCallback(async (message) => {
    const target = conversationRef.current;
    const tombstone = await deleteJson(`/api/conversations/${target}/messages/${message.id}`);
    setMessages((current) => (conversationRef.current === target
      ? refreshQuotes(upsertMessage(current, tombstone), tombstone)
      : current));
  }, [setMessages]);

  /** Clear chat: hide the whole history for this user only. */
  const clearChat = useCallback(async () => {
    const target = conversationRef.current;
    await postJson(`/api/conversations/${target}/clear`);
    if (conversationRef.current === target) setMessages((current) => current.filter(isLocal));
  }, [setMessages]);

  const askClearChat = useCallback(() => setConfirm({
    title: 'Clear chat?',
    message: 'All messages in this chat will be removed from your history.',
    detail: 'Only you will see an empty chat. Other participants keep every message.',
    confirmLabel: 'Clear chat',
    icon: 'fa-broom',
    run: clearChat,
  }), [clearChat]);

  const askDeleteForEveryone = useCallback((message) => setConfirm({
    title: 'Delete for everyone?',
    message: 'This message will be deleted for every participant of the chat.',
    detail: 'They will see "Message deleted" instead. This cannot be undone.',
    confirmLabel: 'Delete for everyone',
    icon: 'fa-trash-can',
    run: () => deleteForEveryone(message),
  }), [deleteForEveryone]);

  /**
   * "Delete" from the message actions: one dialog that offers "Delete for me"
   * and, where allowed, "Delete for everyone".
   */
  const askDelete = useCallback((message) => {
    const forEveryone = !message.deleted && (message.canDeleteForEveryone ?? message.isOwn);
    setConfirm({
      title: 'Delete message?',
      message: forEveryone
        ? 'Delete this message only for you, or for every participant of the chat?'
        : 'This message will be removed from your chat history.',
      detail: forEveryone
        ? 'Deleting for everyone shows "Message deleted" to all participants. This cannot be undone.'
        : 'Other participants will still see it.',
      icon: 'fa-trash-can',
      actions: [
        { label: 'Delete for me', variant: forEveryone ? 'btn-outline-danger' : 'btn-danger', run: () => deleteForMe(message) },
        ...(forEveryone
          ? [{ label: 'Delete for everyone', variant: 'btn-danger', run: () => deleteForEveryone(message) }]
          : []),
      ],
    });
  }, [deleteForMe, deleteForEveryone]);

  return useMemo(() => ({
    live,
    kind,
    conversationId,
    markSeen,
    send,
    retry,
    discard,
    reload,
    edit,
    deleteForMe,
    deleteForEveryone,
    clearChat,
    askClearChat,
    askDeleteForEveryone,
    askDelete,
    replyTo,
    setReplyTo,
    confirm,
    closeConfirm: () => setConfirm(null),
  }), [live, kind, conversationId, markSeen, send, retry, discard, reload, edit, deleteForMe,
    deleteForEveryone, clearChat, askClearChat, askDeleteForEveryone, askDelete, replyTo, confirm]);
}
