import type { Db } from './db';
import { Limiter } from './limiter';
import type { Timeouts } from './room';

export interface Settings {
  /** On a developer's computer only: sign-in codes are printed instead of emailed. */
  devLogin: boolean;
  /** Email sign-in is off until both are set. The sender looks like "Chess <codes@example.com>". */
  brevoApiKey?: string | undefined;
  emailFrom?: string | undefined;
  /** Google sign-in is off until both are set. */
  googleClientId?: string | undefined;
  googleClientSecret?: string | undefined;
  /** Replaced in tests by stand-ins. */
  googleAuthUrl: string;
  googleTokenUrl: string;
  brevoUrl: string;
}

export interface Env {
  db: Db;
  settings: Settings;
  /** Per address, per minute. Mobile networks put many people behind one address. */
  limiter: Limiter;
  authLimiter: Limiter;
}

export interface RoomTimes extends Timeouts {
  /** No ping for this long means the connection is dead. */
  staleMs: number;
}

const MINUTE = 60_000;
type Vars = Record<string, string | undefined>;

export function readSettings(vars: Vars): Settings {
  const devLogin = vars.DEV_LOGIN === '1';
  if (devLogin && vars.NODE_ENV === 'production') throw new Error('DEV_LOGIN prints sign-in codes and must not be set in production');
  return {
    devLogin,
    brevoApiKey: vars.BREVO_API_KEY,
    emailFrom: vars.EMAIL_FROM,
    googleClientId: vars.GOOGLE_CLIENT_ID,
    googleClientSecret: vars.GOOGLE_CLIENT_SECRET,
    googleAuthUrl: vars.GOOGLE_AUTH_URL ?? 'https://accounts.google.com/o/oauth2/v2/auth',
    googleTokenUrl: vars.GOOGLE_TOKEN_URL ?? 'https://oauth2.googleapis.com/token',
    brevoUrl: vars.BREVO_URL ?? 'https://api.brevo.com/v3/smtp/email',
  };
}

export function readTimes(vars: Vars): RoomTimes {
  const ms = (name: string, usual: number) => Number(vars[name] ?? usual);
  return {
    waitingMs: ms('WAITING_MS', 120 * MINUTE), // an unanswered invitation
    idleMs: ms('IDLE_MS', 24 * 60 * MINUTE), // an unfinished game with no moves
    keepMs: ms('KEEP_MS', 60 * MINUTE), // a finished game, for a rematch
    claimMs: ms('CLAIM_MS', 2 * MINUTE), // opponent gone before you can claim the win
    staleMs: ms('STALE_MS', MINUTE),
  };
}

export const newEnv = (db: Db, vars: Vars): Env => ({
  db,
  settings: readSettings(vars),
  limiter: new Limiter(120),
  authLimiter: new Limiter(20),
});
