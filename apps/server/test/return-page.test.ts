import { expect, it } from 'vitest';
import { returnPage } from '../src/accounts/return-page';

it('offers a button back to the app, since browsers may not open an app without a tap', async () => {
  const res = returnPage('chess://sign-in?ticket=abc', true);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('no-store');
  const html = await res.text();
  expect(html).toContain('<a href="chess://sign-in?ticket=abc">');
  expect(html).toContain('content="0;url=chess://sign-in?ticket=abc"');
});

it('cannot be broken out of by the return address', async () => {
  const html = await returnPage('exp://x/"><script>&', false).text();
  expect(html).not.toContain('<script>');
  expect(html).toContain('exp://x/&quot;>&lt;script>&amp;');
});
