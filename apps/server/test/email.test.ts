import { createServer } from 'node:http';
import { afterAll, expect, it } from 'vitest';
import { newEnv, readSettings } from '../src/env';
import { sendCode } from '../src/accounts/sign-in';
import type { Db } from '../src/db';

const received: { key: unknown; body: Record<string, unknown> }[] = [];
let status = 201;
const brevo = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    received.push({ key: req.headers['api-key'], body: JSON.parse(body) });
    res.writeHead(status).end('{}');
  });
});
afterAll(() => brevo.close());

it('sends the code through Brevo, and says so if that fails', async () => {
  await new Promise<void>((r) => brevo.listen(0, '127.0.0.1', r));
  const { port } = brevo.address() as { port: number };
  const env = newEnv({ run: async () => 1 } as unknown as Db, {
    BREVO_API_KEY: 'key', EMAIL_FROM: 'Chess <codes@example.com>', BREVO_URL: `http://127.0.0.1:${port}/`,
  });
  const ask = () => {
    const body = JSON.stringify({ email: 'ann@example.com' });
    return sendCode(new Request('http://x/auth/email', { method: 'POST', body, headers: { 'content-length': `${body.length}` } }), env);
  };
  expect((await ask()).status).toBe(200);
  expect(received[0]).toMatchObject({ key: 'key', body: { sender: { name: 'Chess', email: 'codes@example.com' }, to: [{ email: 'ann@example.com' }] } });
  expect(received[0]!.body.textContent).toMatch(/\b\d{6}\b/);
  status = 401;
  expect((await ask()).status).toBe(502);
});

it('refuses to print sign-in codes in production', () => {
  expect(() => readSettings({ NODE_ENV: 'production', DEV_LOGIN: '1' })).toThrow();
});
