/**
 * Access tokens are stateless JWTs that live 15 minutes. When sessions are revoked
 * (logout everywhere, password change, blocking) the refresh tokens die at once in
 * the database; this list makes the already issued access tokens of those sessions
 * stop working too, for the rest of their short life.
 *
 * It is a plain module-level object (not a Nest provider) because JwtAuthGuard is
 * instantiated by several modules. The API runs as one process; after a restart the
 * list is empty and such tokens may live until they expire (at most 15 minutes).
 */
const ACCESS_TOKEN_LIFETIME_MS = 15 * 60 * 1000;

const sessions = new Map<string, number>();
const users = new Map<string, number>();

function sweep(now: number) {
  for (const [key, until] of sessions) if (until <= now) sessions.delete(key);
  for (const [key, until] of users) if (until + ACCESS_TOKEN_LIFETIME_MS <= now) users.delete(key);
}

export const revokedAccess = {
  /** Access tokens of these sessions are rejected from now on. */
  revokeSessions(ids: string[]) {
    const until = Date.now() + ACCESS_TOKEN_LIFETIME_MS;
    for (const id of ids) sessions.set(id, until);
  },

  /** Every access token of the user issued before now is rejected (blocking, password reset). */
  revokeUser(userId: string) {
    users.set(userId, Math.floor(Date.now() / 1000) * 1000);
  },

  isRevoked(payload: { sub: string; sid?: string; iat?: number }) {
    const now = Date.now();
    if (sessions.size + users.size > 1000) sweep(now);
    if (payload.sid) {
      const until = sessions.get(payload.sid);
      if (until && until > now) return true;
    }
    const since = users.get(payload.sub);
    // iat has a one-second resolution: tokens from earlier seconds are cut off, so a
    // sign-in right after a password reset keeps working.
    return Boolean(since && (payload.iat ?? 0) * 1000 < since);
  },
};
