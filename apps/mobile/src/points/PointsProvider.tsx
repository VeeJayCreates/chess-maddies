import type { ComputerGameRecord, GameResult } from '@chess/core';
import { getRandomBytes } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAccount } from '../account/AccountProvider';
import { getPlayerKey } from '../online/player-key';
import { KEYS, load, store } from '../storage/storage';
import { addComputerGame, addOnlineGame, EMPTY, guestOnline, readLedger, waiting, type Ledger } from './ledger';

export interface Earned {
  points: number;
  /** The daily limit for computer games took some or all of it. */
  limited?: boolean;
  /** Games with hints don't count. */
  hinted?: boolean;
}

interface PointsValue {
  total: number;
  finishedComputerGame(game: Omit<ComputerGameRecord, 'id' | 'endedAt'>, result: GameResult): Earned;
  finishedOnlineGame(id: string, points: number): void;
}

const PointsContext = createContext<PointsValue | null>(null);

/**
 * Everyone earns points, signed in or not. Without an account they're kept on the phone, and
 * signing in moves them to the account. Games finished offline wait here in the same way.
 */
export function PointsProvider({ children }: { children: ReactNode }) {
  const { api, me, setMe, refresh, status, token } = useAccount();
  const [ledger, setLedger] = useState<Ledger>(EMPTY);
  const latest = useRef(ledger);
  const [loaded, setLoaded] = useState(false);
  const claimed = useRef<string | null>(null);
  const busy = useRef(false);

  const change = useCallback((next: Ledger) => {
    if (next === latest.current) return;
    latest.current = next;
    setLedger(next);
    void store(KEYS.points, next);
  }, []);

  useEffect(() => {
    void load<Ledger>(KEYS.points).then((saved) => {
      latest.current = readLedger(saved);
      setLedger(latest.current);
      setLoaded(true);
    });
  }, []);

  /** Moves everything waiting here into the account. Whatever fails stays for next time. */
  const send = useCallback(async () => {
    if (!loaded || !api || !token || busy.current) return;
    busy.current = true;
    try {
      if (claimed.current !== token) {
        const result = await api.claimPoints(await getPlayerKey());
        if (!result.ok) return;
        claimed.current = token;
        setMe(result.data);
        change({ ...latest.current, online: [] });
      }
      for (let next = latest.current.games[0]; next; next = latest.current.games[0]) {
        const { points: _, ...game } = next;
        const result = await api.addComputerGame(game);
        // A game the server won't accept now never will be.
        if (!result.ok && result.error !== 'bad-request') return;
        if (result.ok) setMe(result.data.me);
        change({ ...latest.current, games: latest.current.games.filter((g) => g.id !== game.id) });
      }
    } finally {
      busy.current = false;
    }
  }, [loaded, api, token, setMe, change]);

  useEffect(() => {
    void send();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void send());
    return () => sub.remove();
  }, [send]);

  const value = useMemo<PointsValue>(
    () => ({
      total: (me?.points ?? 0) + waiting(ledger) + (status === 'signed-out' ? guestOnline(ledger) : 0),
      finishedComputerGame(game, result) {
        const id = Array.from(getRandomBytes(8), (b) => b.toString(16).padStart(2, '0')).join('');
        const added = addComputerGame(latest.current, { ...game, id, endedAt: Date.now() }, result);
        change(added.ledger);
        void send();
        return { points: added.points, limited: added.limited };
      },
      finishedOnlineGame(id, points) {
        // The server has already credited an account; a guest's points are only noted here to show them.
        if (status === 'signed-in') void refresh();
        else change(addOnlineGame(latest.current, id, points));
      },
    }),
    [me, ledger, status, change, send, refresh],
  );
  return <PointsContext.Provider value={value}>{children}</PointsContext.Provider>;
}

export function usePoints(): PointsValue {
  const value = useContext(PointsContext);
  if (!value) throw new Error('usePoints must be used inside PointsProvider');
  return value;
}
