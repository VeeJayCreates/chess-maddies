import type { Picked } from './google-picker';

// Browsers sign in through Google's own page. This also keeps the phone-only library out of the web version.
export const pickGoogleAccount = async (_clientId: string): Promise<Picked> => 'unavailable';
