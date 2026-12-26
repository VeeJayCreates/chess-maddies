import type { Me } from '@chess/core';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SERVER_URL } from '../online/config';
import { KEYS, load, store } from '../storage/storage';
import { AccountApi, type ApiError } from './api';
import { loadToken, saveToken } from './token-store';

interface AccountValue {
  status: 'loading' | 'signed-out' | 'signed-in';
  /** The last known profile, kept so it shows at once and offline. */
  me: Me | null;
  token: string | null;
  /** Null when this build has no server. */
  api: AccountApi | null;
  setMe(me: Me): void;
  signIn(token: string): Promise<ApiError | null>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const AccountContext = createContext<AccountValue | null>(null);

/** Who is signed in. Nothing here is needed for offline games. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [me, setMeState] = useState<Me | null>(null);
  const [loaded, setLoaded] = useState(false);
  const api = useMemo(() => (SERVER_URL ? new AccountApi(SERVER_URL, token) : null), [token]);

  const setMe = useCallback((next: Me | null) => {
    setMeState(next);
    void store(KEYS.me, next);
  }, []);

  const forget = useCallback(async () => {
    setToken(null);
    setMe(null);
    await saveToken(null);
  }, [setMe]);

  useEffect(() => {
    void Promise.all([loadToken(), load<Me>(KEYS.me)]).then(([t, m]) => {
      setToken(t);
      setMeState(t ? m : null);
      setLoaded(true);
    });
  }, []);

  const refresh = useCallback(async () => {
    if (!api || !token) return;
    const result = await api.me();
    if (result.ok) setMe(result.data);
    else if (result.error === 'signed-out') await forget();
  }, [api, token, setMe, forget]);

  const signIn = useCallback(
    async (next: string) => {
      const result = await new AccountApi(SERVER_URL!, next).me();
      if (!result.ok) return result.error;
      await saveToken(next);
      setMe(result.data);
      setToken(next);
      return null;
    },
    [setMe],
  );

  const signOut = useCallback(async () => {
    void api?.signOut();
    await forget();
  }, [api, forget]);

  const value = useMemo<AccountValue>(
    () => ({
      status: !loaded ? 'loading' : token ? 'signed-in' : 'signed-out',
      me, token, api, setMe, signIn, signOut, refresh,
    }),
    [loaded, token, me, api, setMe, signIn, signOut, refresh],
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount must be used inside AccountProvider');
  return value;
}
