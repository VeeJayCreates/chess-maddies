import type { AccountError, City, ComputerGameRecord, GameRecord, LeaderboardEntry, LeaderboardScope, Me } from '@chess/core';

export type ApiError = AccountError | 'offline';
export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };
export interface SignInMethods {
  email: boolean;
  google: boolean;
  googleClientId?: string;
}

const TIMEOUT_MS = 12_000;

/** Every account request the app makes. */
export class AccountApi {
  constructor(
    private readonly server: string,
    private readonly token: string | null = null,
  ) {}

  methods = () => this.call<SignInMethods>('GET', '/config');
  sendCode = (email: string) => this.call('POST', '/auth/email', { email });
  verifyCode = (email: string, code: string) => this.call<{ token: string }>('POST', '/auth/email/verify', { email, code });
  redeemTicket = (ticket: string, verifier: string) => this.call<{ token: string }>('POST', '/auth/ticket', { ticket, verifier });
  googleToken = (idToken: string) => this.call<{ token: string }>('POST', '/auth/google/app', { idToken });
  signOut = () => this.call('POST', '/auth/sign-out', {});
  me = () => this.call<Me>('GET', '/me');
  update = (change: { username?: string; avatar?: string }) => this.call<Me>('PATCH', '/me', change);
  deleteAccount = () => this.call('DELETE', '/me');
  games = (before?: number) =>
    this.call<{ games: GameRecord[]; more: boolean }>('GET', before ? `/me/games?before=${before}` : '/me/games');
  cities = (text: string) => this.call<{ cities: City[] }>('GET', `/cities?q=${encodeURIComponent(text)}`);
  nearestCity = (lat: number, lon: number) => this.call<{ city: City }>('POST', '/cities/nearest', { lat, lon });
  setCity = (cityId: number) => this.call<Me>('PUT', '/me/city', { cityId });
  /** Moves the points this phone earned online as a guest into the account. */
  claimPoints = (key: string) => this.call<Me>('POST', '/me/claim', { key });
  addComputerGame = (game: ComputerGameRecord) => this.call<{ points: number; me: Me }>('POST', '/me/computer-games', game);
  reportName = (name: string) => this.call('POST', '/reports', { name });
  leaveLeaderboards = () => this.call<Me>('DELETE', '/me/city');
  leaderboard = (scope: LeaderboardScope) =>
    this.call<{ entries: LeaderboardEntry[] }>('GET', `/leaderboard?scope=${scope}`);

  private async call<T = { ok: true }>(method: string, path: string, body?: unknown): Promise<Result<T>> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(this.server + path, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: abort.signal,
      });
      const data = (await res.json()) as T & { error?: AccountError };
      return res.ok ? { ok: true, data } : { ok: false, error: data.error ?? 'busy' };
    } catch {
      return { ok: false, error: 'offline' };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const ACCOUNT_ERROR: Record<ApiError, string> = {
  'signed-out': 'You have been signed out. Sign in again.',
  'bad-request': 'Something went wrong. Update the app and try again.',
  'bad-email': "That doesn't look like an email address.",
  'bad-code': "That code isn't right, or it has expired. Check it or ask for a new one.",
  'google-failed': "Google sign-in didn't work. Check your phone's date and time, then try again.",
  wait: 'A code was sent recently. Check your email, or wait a minute before asking again.',
  busy: 'The server is busy. Wait a minute and try again.',
  'not-available': "Signing in isn't set up on this server yet.",
  'username-invalid': 'Use 3 to 20 letters, numbers or underscores.',
  'username-taken': 'Someone already has that name.',
  'username-blocked': "That name isn't allowed. Choose another.",
  'no-city': 'Choose a city first.',
  'not-found': 'Nothing found.',
  offline: "Can't reach the server. Check your connection and try again.",
};
