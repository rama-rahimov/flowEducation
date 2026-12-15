/**
 * Who is in the app right now: a user is online while at least one of their
 * Socket.IO connections is open (every page of the app keeps one, see
 * src/lib/chat-socket.js). Closing the app closes the socket; a connection that
 * dies silently is dropped by Socket.IO's heartbeat within about a minute.
 *
 * Kept in memory, like auth/revoked-access.ts: with several API instances this
 * has to move to Redis or the database.
 */
const connections = new Map<string, number>();

export const presence = {
  connect(userId: string) {
    connections.set(userId, (connections.get(userId) ?? 0) + 1);
  },

  disconnect(userId: string) {
    const left = (connections.get(userId) ?? 0) - 1;
    if (left > 0) connections.set(userId, left);
    else connections.delete(userId);
  },

  isOnline(userId: string) {
    return (connections.get(userId) ?? 0) > 0;
  },
};
