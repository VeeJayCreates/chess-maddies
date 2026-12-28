import type { GameRoom } from './game-room';

export interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>;
  DB: D1Database;
  LIMITER: RateLimit;
  AUTH_LIMITER: RateLimit;
  WAITING_MS: string;
  IDLE_MS: string;
  KEEP_MS: string;
  CLAIM_MS: string;
  STALE_MS: string;
  /** "1" on a developer's computer only: sign-in codes are printed instead of emailed. */
  DEV_LOGIN?: string;
  /** Email sign-in is off until both are set. */
  BREVO_API_KEY?: string;
  EMAIL_FROM?: string;
  /** Google sign-in is off until both are set. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** The one extra address Google sign-in may return to, for testing in Expo Go. See docs/DEPLOY.md. */
  EXPO_RETURN?: string;
  /** Replaced in tests by stand-ins. */
  BREVO_URL?: string;
  GOOGLE_AUTH_URL?: string;
  GOOGLE_TOKEN_URL?: string;
  GOOGLE_KEYS_URL?: string;
}
