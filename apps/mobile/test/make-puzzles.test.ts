import { PracticeBoard, StandardGame, type PieceType, type PlayedMove } from '@chess/core';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { LEVELS } from '../src/engine/levels';
import { MATE_SCORE, UciEngine, type Candidate } from '../src/engine/uci-engine';
import { startShippedEngine } from './engine-page';

// Makes the puzzles in src/learn/puzzles.json by playing Stockfish against itself at weak levels
// and looking for positions with exactly one good answer. Slow, so it only runs on request:
//   MAKE_PUZZLES=raw.jsonl npx vitest run make-puzzles
// It adds to the file, so it can be run again, and then writes the best of them.
const out = process.env.MAKE_PUZZLES;
const MINUTES = Number(process.env.MINUTES ?? 4);
const EACH = 40;
const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export interface RawPuzzle { set: 'mate1' | 'mate2' | 'win'; fen: string; line: string[]; pieces: number }

const play = (fen: string, uci: string): { move: PlayedMove; fen: string } => {
  const b = new PracticeBoard(fen);
  const move = b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] as 'q' } : {}) })!;
  return { move, fen: b.fen };
};
const balance = (fen: string) => {
  const b = new PracticeBoard(fen);
  return Object.values(b.position().pieces).reduce((n, p) => n + (p.color === b.turn ? 1 : -1) * VALUE[p.type], 0);
};
const isMate = (fen: string) => { const b = new PracticeBoard(fen); return b.legalMoves().length === 0 && b.position().checkSquare !== null; };

async function examine(engine: UciEngine, fen: string, previous: PlayedMove): Promise<RawPuzzle | null> {
  const board = new PracticeBoard(fen);
  const legal = board.legalMoves();
  const pieces = Object.keys(board.position().pieces).length;
  if (legal.length < 8) return null;
  const mates = legal.filter((m) => m.san.endsWith('#'));
  if (mates.length > 0) return mates.length === 1 && !mates[0]!.promotion ? { set: 'mate1', fen, line: [mates[0]!.uci], pieces } : null;

  const look = (at: string, depth: number) => engine.analyse({ startFen: at, moves: [], depth, moveTimeMs: 3000, lines: 2 });
  const clear = ([a, b]: Candidate[], gap: number) => a !== undefined && b !== undefined && a.score - b.score >= gap;
  const quick = await look(fen, 7);
  if (!clear(quick, 220) || quick[0]!.score < 150) return null;
  const deep = await look(fen, 13);
  const [best, second] = deep;
  if (!best || !second || best.move !== quick[0]!.move) return null;

  if (best.score === MATE_SCORE - 2) {
    // Exactly one way to force mate in two, and not when everything wins anyway.
    if (second.score > MATE_SCORE - 6) return null;
    const first = play(fen, best.move);
    const [reply] = await look(first.fen, 8);
    if (!reply) return null;
    const after = play(first.fen, reply.move);
    const finish = new PracticeBoard(after.fen).legalMoves().find((m) => m.san.endsWith('#'));
    return finish ? { set: 'mate2', fen, line: [best.move, reply.move, finish.uci], pieces } : null;
  }

  if (best.score > MATE_SCORE / 2 || best.score < 200 || second.score > 100 || !clear(deep, 250)) return null;
  // Taking straight back is too obvious to be a puzzle.
  if (previous.captured && best.move.slice(2, 4) === previous.to) return null;
  const start = balance(fen);
  const line: string[] = [];
  let at = fen;
  for (let turn = 0; turn < 3; turn++) {
    const choices = turn === 0 ? deep : await look(at, 12);
    if (turn > 0 && !clear(choices, 180)) return null;
    line.push(choices[0]!.move);
    at = play(at, choices[0]!.move).fen;
    if (isMate(at)) return null;
    const [reply] = await look(at, 12);
    if (!reply) return null;
    const next = play(at, reply.move).fen;
    // Won only if it still is after the best reply, whatever is taken back.
    const gained = balance(next) - start;
    if (gained >= 2 && -balance(at) - start >= 2) {
      const [then] = await look(next, 10);
      return then && then.score >= 200 ? { set: 'win', fen, line, pieces } : null;
    }
    line.push(reply.move);
    at = next;
  }
  return null;
}

it.runIf(out)('makes puzzles', async () => {
  const until = Date.now() + MINUTES * 60_000;
  const seen = new Set<string>();
  const worker = async () => {
    const host = await startShippedEngine();
    const engine = new UciEngine(host.transport);
    while (Date.now() < until) {
      const game = new StandardGame();
      const level = { ...LEVELS[1 + Math.floor(Math.random() * 3)]!, moveTimeMs: 200 };
      while (!game.result().over && game.moveCount < 110 && Date.now() < until) {
        const legalMoves = game.legalUciMoves();
        const uci = game.moveCount < 6 ? legalMoves[Math.floor(Math.random() * legalMoves.length)]!
          : await engine.bestMove({ startFen: game.fen, moves: [], legalMoves, level });
        const played = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] as 'q' } : {}) })!;
        if (game.moveCount < 8 || game.result().over) continue;
        const key = game.fen.split(' ')[0]!;
        if (seen.has(key)) continue;
        seen.add(key);
        const found = await examine(engine, game.fen, played);
        if (found) appendFileSync(out!, JSON.stringify(found) + '\n');
      }
    }
    await host.stop();
  };
  await Promise.all([worker(), worker(), worker()]);
}, (MINUTES + 2) * 60_000);

it.runIf(process.env.PICK_PUZZLES && existsSync(process.env.PICK_PUZZLES!))('picks the best', () => {
  const raw = readFileSync(process.env.PICK_PUZZLES!, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as RawPuzzle);
  const picked = (['mate1', 'win', 'mate2'] as const).flatMap((set) => {
    const pool = [...new Map(raw.filter((p) => p.set === set).map((p) => [p.fen.split(' ')[0], p])).values()];
    // A mix of answering pieces, so it isn't the queen every time.
    const by = new Map<string, RawPuzzle[]>();
    for (const p of pool) {
      const kind = new PracticeBoard(p.fen).position().pieces[p.line[0]!.slice(0, 2)]!.type;
      by.set(kind, [...(by.get(kind) ?? []), p]);
    }
    const chosen: RawPuzzle[] = [];
    while (chosen.length < Math.min(EACH, pool.length)) {
      for (const list of by.values()) { const p = list.shift(); if (p && chosen.length < EACH) chosen.push(p); }
    }
    // Shorter answers and emptier boards first.
    chosen.sort((a, b) => a.line.length - b.line.length || a.pieces - b.pieces);
    return chosen.map((p, i) => ({ id: `${set}-${i + 1}`, fen: p.fen, line: p.line }));
  });
  console.log(raw.length, 'found;', picked.length, 'kept');
  const file = new URL('../src/learn/puzzles.json', import.meta.url);
  writeFileSync(file, `[\n${picked.map((p) => '  ' + JSON.stringify(p)).join(',\n')}\n]\n`);
});
