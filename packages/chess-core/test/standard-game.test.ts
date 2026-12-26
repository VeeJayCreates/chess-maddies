import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { parseUci, StandardGame } from '../src';

function play(game: StandardGame, moves: string) {
  for (const uci of moves.split(' ')) {
    expect(game.move(parseUci(uci)!), `${uci} should be legal`).not.toBeNull();
  }
  return game;
}
const from = (fen: string) => new StandardGame(fen);
const tryUci = (g: StandardGame, uci: string) => g.move(parseUci(uci)!);

describe('move generation', () => {
  // Published perft counts: any rules error changes them.
  it.each([
    ['start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 4, 197281],
    ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
    ['en passant pins', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
    ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ])('matches the published count: %s', (_n, fen, depth, nodes) => {
    expect(new Chess(fen).perft(depth)).toBe(nodes);
  });
});

describe('legal and illegal moves', () => {
  it('plays a legal move and passes the turn', () => {
    const g = new StandardGame();
    expect(tryUci(g, 'e2e4')?.san).toBe('e4');
    expect(g.turn).toBe('b');
  });
  it.each(['e2e5', 'e7e5', 'e1e2', 'a1a3', 'd4d5', 'b1d2', 'e2e4q'])('rejects %s and changes nothing', (m) => {
    const g = new StandardGame();
    const before = g.fen;
    expect(tryUci(g, m)).toBeNull();
    expect(g.fen).toBe(before);
    expect(g.moveCount).toBe(0);
  });
  it('rejects moving a pinned piece', () => {
    expect(tryUci(from('4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1'), 'e2c3')).toBeNull();
  });
  it('rejects a move that leaves the king in check', () => {
    const g = from('4r1k1/8/8/8/8/8/P7/4K3 w - - 0 1');
    expect(tryUci(g, 'a2a3')).toBeNull();
    expect(tryUci(g, 'e1d1')).not.toBeNull();
  });
  it('lists legal destinations', () => {
    expect(new StandardGame().destinations('g1').sort()).toEqual(['f3', 'h3']);
    expect(new StandardGame().destinations('g8')).toEqual([]);
  });
  it('ignores malformed notation', () => {
    for (const bad of ['', 'e2', 'z9e4', 'e7e8k', 'e2e4 ']) expect(parseUci(bad)).toBeNull();
  });
});

describe('castling', () => {
  const open = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  it('castles both ways and moves the rook', () => {
    const k = from(open);
    expect(tryUci(k, 'e1g1')?.san).toBe('O-O');
    expect(k.snapshot().pieces.f1).toEqual({ color: 'w', type: 'r' });
    const q = from(open);
    expect(tryUci(q, 'e1c1')?.san).toBe('O-O-O');
    expect(q.snapshot().pieces.d1).toEqual({ color: 'w', type: 'r' });
  });
  it('is refused out of, through or into check', () => {
    expect(tryUci(from('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1g1')).toBeNull();
    expect(tryUci(from('5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1g1')).toBeNull();
    expect(tryUci(from('6rk/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1g1')).toBeNull();
  });
  it('allows queenside when only b1 is attacked', () => {
    expect(tryUci(from('1r4k1/8/8/8/8/8/8/R3K3 w Q - 0 1'), 'e1c1')).not.toBeNull();
  });
  it('is lost for good once the king has moved', () => {
    const g = play(from(open), 'e1e2 a8b8 e2e1 b8a8');
    expect(tryUci(g, 'e1g1')).toBeNull();
  });
  it('is refused through a piece', () => {
    expect(tryUci(new StandardGame(), 'e1g1')).toBeNull();
  });
});

describe('en passant', () => {
  it('removes the captured pawn', () => {
    const g = play(new StandardGame(), 'e2e4 a7a6 e4e5 d7d5 e5d6');
    const s = g.snapshot();
    expect(s.pieces.d5).toBeUndefined();
    expect(s.pieces.d6).toEqual({ color: 'w', type: 'p' });
    expect(s.captured.w).toEqual(['p']);
  });
  it('is only available immediately', () => {
    const g = play(new StandardGame(), 'e2e4 a7a6 e4e5 d7d5 h2h3 h7h6');
    expect(tryUci(g, 'e5d6')).toBeNull();
  });
});

describe('promotion', () => {
  const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
  it.each(['q', 'r', 'b', 'n'])('promotes to %s', (p) => {
    const g = from(fen);
    expect(tryUci(g, `a7a8${p}`)).not.toBeNull();
    expect(g.snapshot().pieces.a8).toEqual({ color: 'w', type: p });
  });
  it('requires a choice of piece', () => {
    const g = from(fen);
    expect(g.needsPromotion('a7', 'a8')).toBe(true);
    expect(tryUci(g, 'a7a8')).toBeNull();
    expect(g.needsPromotion('a1', 'a2')).toBe(false);
  });
});

describe('endings', () => {
  const ending = (g: StandardGame) => g.result();
  it('checkmate', () => {
    const g = play(new StandardGame(), 'f2f3 e7e5 g2g4 d8h4');
    expect(ending(g)).toEqual({ over: true, winner: 'b', reason: 'checkmate' });
    expect(g.snapshot().checkSquare).toBe('e1');
    expect(tryUci(g, 'a2a3')).toBeNull();
    expect(g.destinations('a2')).toEqual([]);
  });
  it('reports check without ending the game', () => {
    const g = play(new StandardGame(), 'e2e4 f7f6 d1h5');
    expect(g.snapshot().checkSquare).toBe('e8');
    expect(ending(g).over).toBe(false);
  });
  it('stalemate', () => {
    const g = play(from('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1'), 'f1f7');
    expect(ending(g)).toEqual({ over: true, winner: null, reason: 'stalemate' });
  });
  it.each([
    ['K v K', '8/8/4k3/8/8/4K3/8/8 w - - 0 1', true],
    ['K+N v K', '8/8/4k3/8/8/4KN2/8/8 w - - 0 1', true],
    ['K+B v K', '8/8/4k3/8/8/4KB2/8/8 w - - 0 1', true],
    ['K+P v K', '8/8/4k3/8/8/4KP2/8/8 w - - 0 1', false],
    ['K+R v K', '8/8/4k3/8/8/4KR2/8/8 w - - 0 1', false],
  ])('insufficient material: %s', (_n, fen, drawn) => {
    expect(ending(from(fen)).over).toBe(drawn);
  });
  it('threefold repetition', () => {
    const g = play(new StandardGame(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    expect(ending(g).over).toBe(false);
    play(g, 'f6g8');
    expect(ending(g)).toEqual({ over: true, winner: null, reason: 'threefold-repetition' });
  });
  it('fifty-move rule', () => {
    const g = from('8/8/4k3/8/8/4K3/7R/8 w - - 99 80');
    expect(ending(g).over).toBe(false);
    play(g, 'h2h3');
    expect(ending(g)).toEqual({ over: true, winner: null, reason: 'fifty-move-rule' });
  });
  it('checkmate on the hundredth half-move beats the fifty-move rule', () => {
    const g = play(from('6k1/5ppp/8/8/8/8/8/R5K1 w - - 99 80'), 'a1a8');
    expect(ending(g)).toEqual({ over: true, winner: 'w', reason: 'checkmate' });
  });
  it('resignation and agreed draw', () => {
    const r = new StandardGame();
    expect(r.resign('w')).toBe(true);
    expect(ending(r)).toEqual({ over: true, winner: 'b', reason: 'resignation' });
    expect(r.resign('b')).toBe(false);
    expect(tryUci(r, 'e2e4')).toBeNull();
    const d = new StandardGame();
    d.agreeDraw();
    expect(ending(d)).toEqual({ over: true, winner: null, reason: 'agreement' });
  });
});

describe('undo, material and saving', () => {
  it('undoes captures, castling and checkmate', () => {
    const g = play(new StandardGame(), 'e2e4 d7d5 e4d5');
    expect(g.snapshot().materialBalance).toBe(1);
    expect(g.undo(2)).toBe(2);
    expect(g.snapshot().captured).toEqual({ w: [], b: [] });
    expect(g.uciMoves).toEqual(['e2e4']);
    const mate = play(new StandardGame(), 'f2f3 e7e5 g2g4 d8h4');
    mate.undo();
    expect(ending(mate)).toBe(false);
    expect(new StandardGame().undo()).toBe(0);
  });
  it('round-trips through save and restore', () => {
    const g = play(new StandardGame(), 'e2e4 d7d5 e4d5 d8d5');
    g.resign('b');
    const back = StandardGame.restore(JSON.parse(JSON.stringify(g.save())))!;
    expect(back.snapshot()).toEqual(g.snapshot());
  });
  it('restores a game lost by abandonment', () => {
    const g = play(new StandardGame(), 'e2e4');
    expect(g.abandon('b')).toBe(true);
    expect(StandardGame.restore(g.save())!.result()).toEqual({ over: true, winner: 'w', reason: 'abandonment' });
  });
  it('refuses saves that play on after the game ended', () => {
    const mate = play(new StandardGame(), 'f2f3 e7e5 g2g4 d8h4').save();
    expect(StandardGame.restore({ ...mate, moves: [...mate.moves, 'a2a3'] })).toBeNull();
    const rep = play(new StandardGame(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8').save();
    expect(StandardGame.restore(rep)).not.toBeNull();
    expect(StandardGame.restore({ ...rep, moves: [...rep.moves, 'a2a3'] })).toBeNull();
  });
  it('refuses damaged saves', () => {
    const ok = new StandardGame().save();
    for (const bad of [null, {}, 'x', { ...ok, moves: ['e2e5'] }, { ...ok, moves: [5] }, { ...ok, startFen: 'nope' }]) {
      expect(StandardGame.restore(bad)).toBeNull();
    }
  });
  const ending = (g: StandardGame) => g.result().over;
});
