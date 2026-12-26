import type { JoinError, SideChoice } from '@chess/core';

export type ApiError = JoinError | 'offline';
export type ApiResult = { ok: true; code: string } | { ok: false; error: ApiError };

const TIMEOUT_MS = 12_000;

async function post(url: string, body: unknown, token: string | null): Promise<ApiResult> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: abort.signal,
    });
    const data = (await res.json()) as { code?: string; error?: JoinError };
    return data.code ? { ok: true, code: data.code } : { ok: false, error: data.error ?? 'busy' };
  } catch {
    return { ok: false, error: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

export interface Player {
  key: string;
  /** Set when signed in, so the game can be rated and kept in their history. */
  token: string | null;
}

export const createRoom = (server: string, { key, token }: Player, side: SideChoice, rated = false) =>
  post(`${server}/rooms`, { key, side, rated }, token);

/** Safe to repeat: someone already in the room keeps their seat. */
export const joinRoom = (server: string, { key, token }: Player, code: string) =>
  post(`${server}/rooms/${code}/join`, { key }, token);

export const ERROR_TEXT: Record<ApiError, string> = {
  'not-found': 'No room with that code. It may have expired, so ask your friend for a new one.',
  full: 'That room already has two players.',
  busy: 'Too many attempts just now. Wait a minute and try again.',
  'bad-request': 'Something went wrong. Update the app and try again.',
  offline: "Can't reach the server. Check your connection and try again.",
};
