import { createServer } from 'node:http';
import { afterAll, expect, it } from 'vitest';
import { sendCode } from '../src/accounts/sign-in';
import type { Env } from '../src/env';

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
  const statement = { bind: () => statement, run: async () => ({ meta: { changes: 1 } }) };
  const env = {
    DB: { prepare: () => statement }, BREVO_API_KEY: 'key', EMAIL_FROM: 'Chess <codes@example.com>', BREVO_URL: `http://127.0.0.1:${port}/`,
  } as unknown as Env;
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
