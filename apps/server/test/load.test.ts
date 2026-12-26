import { SOCKET_PROTOCOL, StandardGame, type RoomView, type ServerMessage } from '@chess/core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { LiveServer, newKey } from './live-server';

// Slow and only meaningful on an idle computer, so it runs on request: LOAD=1 npx vitest run load
const run = process.env.LOAD ? it : it.skip;
const GAMES = 100;
const PLIES = 40;

const server = new LiveServer();
beforeAll(() => (process.env.LOAD ? server.start() : undefined), 40_000);
afterAll(async () => {
  if (process.env.LOAD) console.log('SERVER', server.log.slice(0, 1800));
  await server.stop();
});

/** Node lets a client set headers, which keeps 200 players from sharing one address and its limit. */
type NodeSocket = new (url: string, options: { protocols: string[]; headers: Record<string, string> }) => WebSocket;

run(`plays ${GAMES} games at once`, async () => {
  const delays: number[] = [];
  let finished = 0;
  const game = async (n: number) => {
    const keys = [newKey(), newKey()];
    const code = await server.create(keys[0]!);
    await server.post(`/rooms/${code}/join`, { key: keys[1] });
    const sent = new Map<number, number>();
    await Promise.all(
      keys.map(
        (key, i) =>
          new Promise<void>((resolve, reject) => {
            const ws = new (WebSocket as unknown as NodeSocket)(`${server.url.replace('http', 'ws')}/rooms/${code}/socket`, {
              protocols: [SOCKET_PROTOCOL, key],
              headers: { 'x-forwarded-for': `10.1.${n}.${i}` },
            });
            const rules = new StandardGame();
            const receive = (room: RoomView) => {
              for (const uci of room.moves.slice(rules.moveCount)) {
                rules.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: 'q' as const } : {}) });
                const at = sent.get(rules.moveCount);
                if (at && rules.turn === room.you) delays.push(performance.now() - at);
              }
              if (rules.moveCount >= PLIES || rules.result().over) return (ws.close(), resolve());
              if (room.opponent !== 'online' || rules.turn !== room.you || sent.has(rules.moveCount + 1)) return;
              const legal = rules.legalUciMoves().filter((m) => m.length === 4 || m.endsWith('q'));
              const uci = legal[(rules.moveCount * 7 + n) % legal.length]!;
              sent.set(rules.moveCount + 1, performance.now());
              ws.send(JSON.stringify({ t: 'move', game: 1, ply: rules.moveCount, uci }));
            };
            ws.onmessage = (e) => {
              const m = JSON.parse(String(e.data)) as ServerMessage;
              if (m.t === 'state') receive(m.room);
              else reject(new Error(JSON.stringify(m)));
            };
          }),
      ),
    );
    finished++;
  };
  await Promise.all(Array.from({ length: GAMES }, (_, n) => game(n)));
  delays.sort((a, b) => a - b);
  const at = (p: number) => Math.round(delays[Math.floor(delays.length * p)]!);
  console.log(`LOAD moves ${delays.length}, reached the opponent in: median ${at(0.5)} ms, 95% ${at(0.95)} ms, slowest ${at(0.999)} ms`);
  expect(finished).toBe(GAMES);
}, 60_000);
