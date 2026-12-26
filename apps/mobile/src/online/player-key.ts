import { getRandomBytesAsync } from 'expo-crypto';
import { PLAYER_KEY } from '@chess/core';
import { KEYS, load, store } from '../storage/storage';

let pending: Promise<string> | null = null;

/** This device's secret. The server uses it to give a returning player their seat back. */
export function getPlayerKey(): Promise<string> {
  pending ??= (async () => {
    const saved = await load<string>(KEYS.playerKey);
    if (typeof saved === 'string' && PLAYER_KEY.test(saved)) return saved;
    const key = Array.from(await getRandomBytesAsync(16), (b) => b.toString(16).padStart(2, '0')).join('');
    await store(KEYS.playerKey, key);
    return key;
  })();
  return pending;
}
