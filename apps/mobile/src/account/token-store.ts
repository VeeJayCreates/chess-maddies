import * as SecureStore from 'expo-secure-store';

// Kept in the phone's encrypted keystore, not with ordinary settings.
const KEY = 'session';

export const loadToken = () => SecureStore.getItemAsync(KEY).catch(() => null);
export const saveToken = (token: string | null) =>
  token === null ? SecureStore.deleteItemAsync(KEY) : SecureStore.setItemAsync(KEY, token);
