import { SOCKET_PROTOCOL, type ClientMessage, type RoomView, type ServerMessage, type SideChoice } from '@chess/core';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../scripts/build.mjs';
import { startLocalDb, type LocalDb } from '../scripts/local-db.mjs';

const built = buildServer(mkdtempSync(join(tmpdir(), 'chess-server-')));
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const anyAddress = () => `10.${randomBytes(3).join('.')}`;
export const newKey = () => randomBytes(16).toString('hex');

export const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
  });

/** The real server as its own program, with short time limits, on a real Postgres. */
export class LiveServer {
  private process: ChildProcess | null = null;
  private db: LocalDb | null = null;
  url = '';
  log = '';

  constructor(
    private readonly vars: Record<string, number | string> = {},
    /** Share another server's database, as happens while a new version is released. */
    private readonly beside?: LiveServer,
  ) {}

  async database(): Promise<LocalDb> {
    if (this.beside) return this.beside.database();
    return (this.db ??= await startLocalDb({ port: await freePort() }));
  }

  async start() {
    const db = await this.database();
    const port = await freePort();
    this.url = `http://127.0.0.1:${port}`;
    const vars = Object.fromEntries(Object.entries(this.vars).map(([k, v]) => [k, String(v)]));
    const child = spawn(process.execPath, ['--enable-source-maps', join(await built, 'server.mjs')], {
      env: { ...process.env, NODE_ENV: 'test', DATABASE_POOL_MAX: '1', PORT: String(port), DATABASE_URL: db.url, ...vars },
    });
    this.process = child;
    child.stdout.on('data', (d) => (this.log += d));
    child.stderr.on('data', (d) => (this.log += d));
    for (let i = 0; i < 300; i++) {
      if (child.exitCode !== null) break;
      if (await fetch(`${this.url}/j/ABC234`).then((r) => r.ok, () => false)) return;
      await sleep(100);
    }
    throw new Error(`Server did not start:\n${this.log}`);
  }

  /** Stops the program but keeps its database, so it can be started again. */
  async halt() {
    const child = this.process;
    if (!child || child.exitCode !== null) return;
    const gone = new Promise((r) => child.once('exit', r));
    child.kill();
    await gone;
  }

  async stop() {
    await this.halt();
    await this.db?.stop();
  }

  post(path: string, body: unknown, token?: string) {
    return this.call('POST', path, token, body);
  }

  /** Each call comes from a new address unless given one, as the server limits requests by address. */
  call(method: string, path: string, token?: string, body?: unknown, ip = anyAddress()) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': `1.1.1.1, ${ip}` };
    if (token) headers.authorization = `Bearer ${token}`;
    return fetch(this.url + path, { method, headers, redirect: 'manual', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  }

  /** Signs in by email and returns the session token. */
  async signIn(email: string) {
    const sent = await this.call('POST', '/auth/email', undefined, { email });
    if (!sent.ok) throw new Error(`send: ${sent.status} ${await sent.text()}`);
    const res = await this.call('POST', '/auth/email/verify', undefined, { email, code: await this.codeFor(email) });
    if (!res.ok) throw new Error(`verify: ${res.status} ${await res.text()}`);
    return ((await res.json()) as { token: string }).token;
  }

  /** The newest code the server printed for this address. */
  async codeFor(email: string) {
    for (let i = 0; i < 40; i++) {
      const codes = [...this.log.matchAll(/Sign-in code for (\S+): (\d{6})/g)].filter((m) => m[1] === email);
      if (codes.length) return codes.at(-1)![2]!;
      await sleep(50);
    }
    throw new Error(`No code for ${email}`);
  }

  async create(key: string, side: SideChoice = 'w', token?: string, rated = false) {
    const res = await this.post('/rooms', { key, side, rated }, token);
    if (res.status !== 201) throw new Error(`create: ${res.status} ${await res.text()}`);
    return ((await res.json()) as { code: string }).code;
  }

  /** A connected pair, with the room creator playing White. */
  async pair(tokens: [string?, string?] = [], rated = false) {
    const keys = [newKey(), newKey()] as const;
    const code = await this.create(keys[0], 'w', tokens[0], rated);
    await this.post(`/rooms/${code}/join`, { key: keys[1] }, tokens[1]);
    const white = new TestClient(this.url, code, keys[0]);
    const black = new TestClient(this.url, code, keys[1]);
    await Promise.all([white.until((r) => r.opponent === 'online'), black.until((r) => r.opponent === 'online')]);
    return { code, keys, white, black };
  }
}

/** A bare WebSocket player that shares nothing with the server or the other client. */
export class TestClient {
  readonly socket: WebSocket;
  room: RoomView | null = null;
  rejections: string[] = [];
  closeCode: number | null = null;
  private changed = new Set<() => void>();
  private readonly pings: ReturnType<typeof setInterval>;

  constructor(base: string, code: string, key: string) {
    this.socket = new WebSocket(`${base.replace('http', 'ws')}/rooms/${code}/socket`, [SOCKET_PROTOCOL, key]);
    this.socket.onmessage = (e) => {
      if (e.data === 'pong') return;
      const m = JSON.parse(String(e.data)) as ServerMessage;
      if (m.t === 'state') this.room = m.room;
      else if (m.t === 'bye') this.closeCode = m.code;
      else this.rejections.push(m.reason);
      this.changed.forEach((f) => f());
    };
    this.pings = setInterval(() => this.socket.readyState === WebSocket.OPEN && this.socket.send('ping'), 300);
    this.socket.onclose = (e) => {
      clearInterval(this.pings);
      this.closeCode ??= e.code;
      this.changed.forEach((f) => f());
    };
  }

  /** Stays connected but says nothing more, like a phone that lost signal. */
  goSilent() {
    clearInterval(this.pings);
  }

  send(m: ClientMessage) {
    this.socket.send(JSON.stringify(m));
  }

  move(uci: string) {
    this.send({ t: 'move', game: this.room!.game, ply: this.room!.moves.length, uci });
  }

  async wait(ready: () => boolean, what = 'condition') {
    if (ready()) return;
    await new Promise<void>((resolve, reject) => {
      const check = () => {
        if (!ready()) return;
        clearTimeout(timer);
        this.changed.delete(check);
        resolve();
      };
      const timer = setTimeout(() => {
        this.changed.delete(check);
        reject(new Error(`Timed out: ${what}. Closed: ${this.closeCode}. Room: ${JSON.stringify(this.room)}`));
      }, 4000);
      this.changed.add(check);
    });
  }

  until(ready: (r: RoomView) => boolean) {
    return this.wait(() => this.room !== null && ready(this.room), ready.toString());
  }

  closed() {
    return this.wait(() => this.closeCode !== null, 'socket to close');
  }
}
