import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Where the server is. Set EXPO_PUBLIC_SERVER_URL for real builds. In development it defaults to
 * port 8787 on the computer that is serving the app, so a phone on the same Wi-Fi just works.
 */
function findServer(): string | null {
  const configured = process.env.EXPO_PUBLIC_SERVER_URL;
  if (configured) return configured.replace(/\/+$/, '');
  if (!__DEV__) return null;
  const host = Platform.OS === 'web' ? window.location.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:8787` : null;
}

export const SERVER_URL = findServer();
