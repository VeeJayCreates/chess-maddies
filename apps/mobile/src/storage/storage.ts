import AsyncStorage from '@react-native-async-storage/async-storage';

// Saved data is a convenience: a failed read or write must never stop a game.
export async function load<T>(key: string): Promise<T | null> {
  try {
    const text = await AsyncStorage.getItem(key);
    return text === null ? null : (JSON.parse(text) as T);
  } catch (e) {
    console.warn(`Could not read ${key}:`, e);
    return null;
  }
}

export async function store(key: string, value: unknown): Promise<void> {
  try {
    if (value === null) await AsyncStorage.removeItem(key);
    else await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`Could not save ${key}:`, e);
  }
}

export const KEYS = {
  settings: 'settings.v1',
  computerGame: 'computer-game.v1',
  miniGame: 'mini-game.v1',
  localGame: 'local-game.v1',
  playerKey: 'player-key.v1',
  onlineRoom: 'online-room.v1',
  me: 'me.v1',
  points: 'points.v1',
  learn: 'learn.v1',
  review: 'review.v1',
} as const;
