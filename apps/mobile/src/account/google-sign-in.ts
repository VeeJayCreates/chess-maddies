import { CryptoDigestAlgorithm, digestStringAsync, getRandomBytesAsync } from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AccountApi, type Result } from './api';

/**
 * Opens Google in the browser. The server hands back a one-time ticket that only works together
 * with the verifier made here, so another app catching the link can't use it.
 * Returns null if the person closed the browser.
 */
export async function signInWithGoogle(server: string): Promise<Result<{ token: string }> | null> {
  const verifier = Array.from(await getRandomBytesAsync(32), (b) => b.toString(16).padStart(2, '0')).join('');
  const challenge = await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier);
  const back = Linking.createURL('/sign-in', { scheme: 'chess' }).replace('chess:///', 'chess://');
  const url = `${server}/auth/google?challenge=${challenge}&return=${encodeURIComponent(back)}`;
  const result = await WebBrowser.openAuthSessionAsync(url, back);
  if (result.type !== 'success') return null;
  const ticket = Linking.parse(result.url).queryParams?.ticket;
  if (typeof ticket !== 'string') return result.url.includes('cancelled') ? null : { ok: false, error: 'bad-code' };
  return new AccountApi(server).redeemTicket(ticket, verifier);
}
