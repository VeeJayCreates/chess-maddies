import { expect, it } from 'vitest';
import { mayReturnTo } from '../src/accounts/sign-in';

it('returns from Google only to the app, and to one exact Expo Go address while testing', () => {
  const expo = 'exp://192.168.1.11:8081/--/sign-in';
  expect(mayReturnTo('chess://sign-in', {})).toBe(true);
  expect(mayReturnTo(expo, {})).toBe(false);
  expect(mayReturnTo('', { EXPO_RETURN: '' })).toBe(false);
  expect(mayReturnTo(expo, { EXPO_RETURN: expo })).toBe(true);
  for (const other of ['exp://192.168.1.12:8081/--/sign-in', `${expo}/x`, `${expo}@evil.example`, 'http://localhost:8081/']) {
    expect(mayReturnTo(other, { EXPO_RETURN: expo }), other).toBe(false);
  }
});
