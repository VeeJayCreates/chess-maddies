/**
 * Makes the Play Store pictures from the real app, in a hidden Microsoft Edge with a throwaway profile.
 *   cd apps/mobile && npx expo export --platform web --output-dir <folder>
 *   node docs/play-store/make-graphics.mjs <folder> [names to make...]
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const [folder, ...only] = process.argv.slice(2);
const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '../..');
const EDGE = process.env.BROWSER_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The Italian Game, and Légal's mate.
const ITALIAN = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8'.split(' ');
const LEGAL = 'e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 g7g6 f3e5 g4d1 c4f7 e8e7 c3d5'.split(' ');
const QUEENS_GAMBIT = 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 h7h6 g5h4 b7b6'.split(' ');
const game = (moves) => ({ version: 1, startFen: START, moves, declared: null });
const MINI_START = 'rnbqk/ppppp/5/PPPPP/RNBQK w - - 0 1';
const settings = { view: '3d', boardTheme: 'walnut', pieceTheme: 'boxwood', sound: false, vibration: false };
const learned = {
  lessons: ['goal', 'rook', 'bishop', 'queen', 'king', 'knight'],
  puzzles: Array.from({ length: 14 }, (_, i) => `mate1-${i + 1}`),
};

const SHOTS = [
  { name: '1-play-the-computer', path: '/computer/game', title: 'Play chess offline', note: '8 levels, no internet needed', data: { 'computer-game.v1': { playerColor: 'w', levelId: 3, game: game(ITALIAN) } } },
  { name: '2-home', path: '/', title: 'Chess, all in one app', note: 'No ads and no account needed' },
  { name: '3-two-players', path: '/local', title: '2 players, 1 phone', note: 'Pass and play with a friend', data: { 'local-game.v1': { autoRotate: false, game: game(QUEENS_GAMBIT) }, 'settings.v1': { ...settings, boardTheme: 'tournament' } } },
  { name: '4-learn', path: '/learn', title: 'Learn chess from zero', note: '15 short lessons for beginners' },
  { name: '5-puzzles', path: '/puzzles/mate1', title: 'Find the checkmate', note: '116 puzzles, with hints' },
  { name: '6-review', path: '/review', title: 'Learn from every game', note: 'See which moves cost you most', data: { 'review.v1': { game: game(LEGAL), you: 'b' } }, until: 'First mistake', click: 'First mistake', then: 'Better was' },
  { name: '7-online', path: '/online', title: 'Play online with friends', note: 'Share a link or a short code' },
  { name: '8-mini-chess', path: '/mini/game', title: 'Quick Mini Chess', note: 'A 5 by 5 board for short breaks', data: { 'mini-game.v1': { playerColor: 'w', levelId: 1, game: { ...game([]), startFen: MINI_START } } } },
];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.ttf': 'font/ttf', '.wav': 'audio/wav' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/__blank') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!DOCTYPE html>');
  let file = path.startsWith('/__repo/') ? join(root, normalize(path.slice(7))) : join(folder, normalize(path));
  // Any other address is a screen of the app, which finds its own way from index.html.
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(folder, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const site = `http://127.0.0.1:${server.address().port}`;

const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'chess-shots-'))}`, '--no-first-run', '--hide-scrollbars', '--mute-audio', 'about:blank']);
const address = await new Promise((resolve, reject) => {
  let log = '';
  edge.stderr.on('data', (d) => {
    log += d;
    const found = /listening on ws:\/\/([^/]+)/.exec(log);
    if (found) resolve(found[1]);
  });
  setTimeout(() => reject(new Error(`Edge did not start: ${log}`)), 60_000).unref();
});
const page = (await (await fetch(`http://${address}/json`)).json()).find((t) => t.type === 'page');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (socket.onopen = r));
let next = 0;
const pending = new Map();
socket.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) pending.get(m.id)?.(m);
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const size = (width, height, scale) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
const go = async (url) => {
  await send('Page.navigate', { url });
  await sleep(1500);
  await run('Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]).then(() => true)');
};
/** Waits until the screen has its text and pictures and has stopped changing, however slow the computer is. */
const ready = async (until = '\\w{3}') => {
  let before = '';
  for (let same = 0, i = 0; i < 150; i++) {
    await sleep(600);
    const now = await run(`(() => { const t = document.body.innerText, p = [...document.images]; return new RegExp(${JSON.stringify(until)}).test(t) && p.length > 3 && p.every((i) => i.complete && i.naturalWidth) ? p.length + t : ''; })()`);
    same = now && now === before ? same + 1 : 0;
    before = now;
    if (same === 4) return;
  }
  throw new Error(`Not ready. It shows: ${await run('document.body.innerText.slice(0, 300)')}`);
};
const capture = async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
const picture = async (html) => {
  await run(`document.open(); document.write(${JSON.stringify(html)}); document.close(); true`);
  await sleep(400);
  await run('Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]).then(() => true)');
  return capture();
};

const FONTS = `<style>
@font-face{font-family:Gloock;src:url(/__repo/node_modules/@expo-google-fonts/gloock/400Regular/Gloock_400Regular.ttf)}
@font-face{font-family:Figtree;src:url(/__repo/node_modules/@expo-google-fonts/figtree/500Medium/Figtree_500Medium.ttf)}
*{box-sizing:border-box;margin:0}body{overflow:hidden;color:#F5EFE0;font-family:Figtree}h1{font:400 1em/1.1 Gloock}</style>`;

try {
  for (const shot of SHOTS.filter((s) => !only.length || only.includes(s.name[0]))) {
    // As wide as a common phone. The caption takes the top fifth of the finished picture.
    await size(400, 736, 3);
    await go(`${site}/__blank`);
    const data = { 'settings.v1': settings, 'learn.v1': learned, ...shot.data };
    await run(`localStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(data)})) if (v) localStorage.setItem(k, JSON.stringify(v)); true`);
    await go(site + shot.path);
    await ready(shot.until);
    if (shot.click) {
      await run(`[...document.querySelectorAll('[role=button]')].find((b) => b.innerText.includes(${JSON.stringify(shot.click)})).click()`);
      await ready(shot.then);
    }
    const app = (await capture()).toString('base64');
    await size(360, 640, 3);
    await go(`${site}/__blank`);
    const out = await picture(`<!DOCTYPE html>${FONTS}<body style="height:640px;background:linear-gradient(#23443A,#0E1713 70%);text-align:center;padding-top:26px">
<h1 style="font-size:31px;color:#F6DB9E;padding:0 12px">${shot.title}</h1><p style="margin:7px 0 18px;font-size:16.5px;color:#DDE3DC">${shot.note}</p>
<img src="data:image/png;base64,${app}" style="width:276px;border-radius:26px;border:5px solid #050907;box-shadow:0 0 0 1px #5C6F64,0 18px 50px #000">`);
    writeFileSync(join(here, 'screenshots', `${shot.name}.png`), out);
    console.log(shot.name);
  }
  if (!only.length || only.includes('g')) {
    await size(1024, 500, 1);
    await go(`${site}/__blank`);
    writeFileSync(join(here, 'feature-graphic.png'), await picture(`<!DOCTYPE html>${FONTS}<body style="height:500px;background:#0E1713">
<img src="/__repo/apps/mobile/assets/3d/scenes/hero.webp" style="position:absolute;right:-20px;top:50%;width:640px;transform:translateY(-50%)">
<div style="position:absolute;inset:0;background:linear-gradient(90deg,#0E1713 41%,rgba(14,23,19,0) 72%)"></div>
<div style="position:absolute;left:64px;top:50%;transform:translateY(-50%);width:470px"><h1 style="font-size:84px">Chess<br><span style="color:#F6DB9E">Maddies</span></h1>
<p style="margin-top:20px;font-size:28px;line-height:1.35;color:#DDE3DC">Play offline. Learn step by step. Challenge a friend.</p></div>`));
    await size(512, 512, 1);
    await go(`${site}/__blank`);
    writeFileSync(join(here, 'icon-512.png'), await picture('<!DOCTYPE html><body style="margin:0"><img src="/__repo/apps/mobile/assets/icon.png" width="512" height="512" style="display:block">'));
    console.log('feature graphic and icon');
  }
} finally {
  await send('Browser.close').catch(() => {});
  edge.kill();
  server.close();
  socket.close();
}
