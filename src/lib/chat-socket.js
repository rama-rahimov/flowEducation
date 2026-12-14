'use client';

import { io } from 'socket.io-client';

// One Socket.IO connection per browser tab, shared by every chat on the page.
// It goes to /socket.io on the same origin; next.config.js forwards that path
// to the API, so the login cookie authenticates it and no token is exposed.
let socket = null;
let users = 0;
let releaseTimer = null;

export function acquireChatSocket() {
  if (typeof window === 'undefined') return null;
  window.clearTimeout(releaseTimer);
  users += 1;
  if (!socket) {
    socket = io({
      path: '/socket.io',
      addTrailingSlash: false,
      withCredentials: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });
  }
  return socket;
}

export function releaseChatSocket() {
  users = Math.max(0, users - 1);
  if (users > 0 || !socket) return;
  // Short delay so a quick unmount/mount (page change, React strict mode)
  // keeps the same connection.
  releaseTimer = window.setTimeout(() => {
    if (users === 0 && socket) {
      socket.disconnect();
      socket = null;
    }
  }, 2000);
}

// Chats currently open on screen in this tab (a chat page, a class chat panel,
// the support widget). A new message in one of them needs no sound while the
// tab is visible: the user is already looking at it.
const openConversations = new Map();

export function markConversationOpen(conversationId) {
  if (!conversationId) return () => {};
  openConversations.set(conversationId, (openConversations.get(conversationId) ?? 0) + 1);
  return () => {
    const count = (openConversations.get(conversationId) ?? 1) - 1;
    if (count > 0) openConversations.set(conversationId, count);
    else openConversations.delete(conversationId);
  };
}

export function isConversationOpen(conversationId) {
  return openConversations.has(conversationId);
}
