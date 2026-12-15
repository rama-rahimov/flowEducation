import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { AuthPayload } from '../auth/jwt-auth.guard.js';
import { revokedAccess } from '../auth/revoked-access.js';
import { presence } from './presence.js';

// Same cookie the Next.js app sets on login (src/lib/auth.js). The browser
// reaches this gateway through the Next.js /socket.io rewrite, so the httpOnly
// cookie travels with the handshake and the token never reaches page scripts.
const TOKEN_COOKIE = 'flowedu_token';

function readCookie(header: string | undefined, name: string) {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return undefined;
}

export const CHAT_EVENTS = {
  ready: 'chat:ready',
  messageNew: 'message:new',
  messageStatus: 'message:status',
  messageUpdated: 'message:updated',
  messageDeleted: 'message:deleted',
  conversationCleared: 'conversation:cleared',
} as const;

/**
 * Real-time channel for chats. Every socket joins the room of its user, and
 * the chat service decides which users receive an event. Clients only listen:
 * every change goes through the REST endpoints, where access is checked.
 */
@WebSocketGateway({
  path: '/socket.io',
  // Next.js would redirect "/socket.io/" to "/socket.io", so use no trailing slash.
  addTrailingSlash: false,
  cors: {
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server?: Server;

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(client: Socket) {
    const authHeader = client.handshake.headers.authorization;
    const token =
      (typeof client.handshake.auth?.token === 'string' ? client.handshake.auth.token : undefined) ??
      (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined) ??
      readCookie(client.handshake.headers.cookie, TOKEN_COOKIE);

    if (!token) {
      client.emit('chat:error', { message: 'Unauthorized' });
      client.disconnect(true);
      return;
    }

    try {
      const payload = await this.jwt.verifyAsync<AuthPayload>(token);
      if (revokedAccess.isRevoked(payload)) throw new Error('revoked');
      client.data.userId = payload.sub;
      await client.join(this.userRoom(payload.sub));
      // The socket may have closed while we were verifying the token.
      if (client.connected) {
        presence.connect(payload.sub);
        client.data.countedOnline = true;
      }
      client.emit(CHAT_EVENTS.ready, { at: new Date().toISOString() });
    } catch {
      client.emit('chat:error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    if (client.data?.countedOnline && client.data.userId) {
      client.data.countedOnline = false;
      presence.disconnect(client.data.userId);
    }
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    if (!this.server) return;
    try {
      this.server.to(this.userRoom(userId)).emit(event, payload);
    } catch (error) {
      this.logger.warn(`Could not emit ${event}: ${(error as Error).message}`);
    }
  }

  private userRoom(userId: string) {
    return `user:${userId}`;
  }
}
