import { router } from 'expo-router';
import { KEYS, store } from '../storage/storage';
import { SERVER_URL } from './config';
import { getPlayerKey } from './player-key';
import { ERROR_TEXT, type ApiResult } from './rooms-api';

/** Creates or joins a room, then shows it. Returns a message to display if it didn't work. */
export async function openRoom(ask: (server: string, key: string) => Promise<ApiResult>): Promise<string | null> {
  if (!SERVER_URL) return "Online play isn't set up in this version of the app.";
  const result = await ask(SERVER_URL, await getPlayerKey());
  if (!result.ok) return ERROR_TEXT[result.error];
  await store(KEYS.onlineRoom, result.code);
  router.replace({ pathname: '/online/[code]', params: { code: result.code } });
  return null;
}
