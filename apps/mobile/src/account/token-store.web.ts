import { load, store } from '../storage/storage';

// Browsers have no secure store. The web version is for development only.
export const loadToken = () => load<string>('session.v1');
export const saveToken = (token: string | null) => store('session.v1', token);
