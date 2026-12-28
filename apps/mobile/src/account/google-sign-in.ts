import { CryptoDigestAlgorithm, digestStringAsync, getRandomBytesAsync } from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AccountApi, type Result } from './api';
import { pickGoogleAccount } from './google-picker';

/** Signs in with Google. Returns null if the person changed their mind. */
export async function signInWithGoogle(server: string, clientId?: string): Promise<Result<{ token: string }> | null> {
  const picked = clientId ? await pickGoogleAccount(clientId) : 'unavailable';
  if (picked === 'cancelled') return null;
  if (picked === 'unavailable') return signInWithBrowser(server);
  return new AccountApi(server).googleToken(picked.idToken);
}

/**
 * Opens Google in the browser, where there is no account picker. The server hands back a one-time ticket that only works together
 * with the verifier made here, so another app catching the link can't use it.
 * Returns null if the person closed the browser.
 */
async function signInWithBrowser(server: string): Promise<Result<{ token: string }> | null> {
  const verifier = Array.from(await getRandomBytesAsync(32), (b) => b.toString(16).padStart(2, '0')).join('');
  const challenge = await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier);
  const back = Linking.createURL('/sign-in', { scheme: 'chess' }).replace('chess:///', 'chess://');
  const url = `${server}/auth/google?challenge=${challenge}&return=${encodeURIComponent(back)}`;
  const returned = await openAndReturn(url, back);
  if (!returned) return null;
  const ticket = Linking.parse(returned).queryParams?.ticket;
  if (typeof ticket !== 'string') return returned.includes('cancelled') ? null : { ok: false, error: 'bad-code' };
  return new AccountApi(server).redeemTicket(ticket, verifier);
}

/**
 * On Android the app can come to the front just before the link that opened it arrives, which looks
 * the same as closing the browser. So wait a moment for the link before giving up.
 */
async function openAndReturn(url: string, back: string): Promise<string | null> {
  let arrived: (link: string) => void;
  const link = new Promise<string>((resolve) => (arrived = resolve));
  const listener = Linking.addEventListener('url', (event) => {
    if (event.url.startsWith(back)) arrived(event.url);
  });
  try {
    const result = await WebBrowser.openAuthSessionAsync(url, back);
    if (result.type === 'success') return result.url;
    return await Promise.race([link, new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500))]);
  } finally {
    listener.remove();
  }
}
