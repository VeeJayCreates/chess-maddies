import { Platform, TurboModuleRegistry } from 'react-native';

export type Picked = { idToken: string } | 'cancelled' | 'unavailable';

/**
 * Android's own account picker, which opens inside the app. Expo Go doesn't have it, so the library
 * is only loaded when its native half is there. `clientId` is the server's: Google makes the token for
 * the server, and recognises this app by its package name and signing certificate.
 */
export async function pickGoogleAccount(clientId: string): Promise<Picked> {
  if (Platform.OS !== 'android' || !TurboModuleRegistry.get('RNGoogleSignin')) return 'unavailable';
  try {
    const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } =
      require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
    GoogleSignin.configure({ webClientId: clientId });
    try {
      await GoogleSignin.hasPlayServices();
      // Otherwise it silently reuses the last account instead of asking.
      await GoogleSignin.signOut();
      const answer = await GoogleSignin.signIn();
      if (!isSuccessResponse(answer)) return 'cancelled';
      return answer.data.idToken ? { idToken: answer.data.idToken } : 'unavailable';
    } catch (e) {
      if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) return 'cancelled';
      throw e;
    }
  } catch (e) {
    console.warn('The Google account picker did not work, so the browser is used instead:', e);
    return 'unavailable';
  }
}
