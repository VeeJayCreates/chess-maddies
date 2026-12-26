import type { GameRoom } from './game-room';

export interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>;
  LIMITER: RateLimit;
  WAITING_MS: string;
  IDLE_MS: string;
  KEEP_MS: string;
  CLAIM_MS: string;
  STALE_MS: string;
}
