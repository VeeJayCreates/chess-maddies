import { parseRoomCode, type ClientMessage } from '@chess/core';
import { describe, expect, it } from 'vitest';
import { parseMessage } from '../src/messages';
import { Room, type RoomData, type Seat } from '../src/room';

const T = { waitingMs: 1000, idleMs: 5000, keepMs: 500, claimMs: 100 };
const open = (side: 'w' | 'b' | 'random' = 'w', random = 0) => Room.create('ABC234', 'alice', null, { side, rated: false }, 0, random, T);

/** Alice (White) and Bob, both connected. */
function started() {
  const room = open();
  room.join('bob', null, 0);
  room.setOnline(0, true, 0);
  room.setOnline(1, true, 0);
  return room;
}
const move = (room: Room, seat: Seat, uci: string, now = 0) =>
  room.handle(seat, { t: 'move', game: room.data.gameNumber, ply: room.data.game.moves.length, uci }, now);
const act = (room: Room, seat: Seat, m: Partial<ClientMessage>, now = 0) =>
  room.handle(seat, { game: room.data.gameNumber, ...m } as ClientMessage, now);
const playMate = (room: Room) => {
  move(room, 0, 'f2f3');
  move(room, 1, 'e7e5');
  move(room, 0, 'g2g4');
  move(room, 1, 'd8h4');
};

describe('seats', () => {
  it('gives the creator the chosen side, or a random one', () => {
    expect(open('w').view(0, 0).you).toBe('w');
    expect(open('b').view(0, 0).you).toBe('b');
    expect(open('random', 0.2).view(0, 0).you).toBe('w');
    expect(open('random', 0.8).view(0, 0).you).toBe('b');
  });
  it('seats one guest, refuses a third player, and lets both return', () => {
    const room = open();
    expect(room.join('bob', null, 0)).toBe(1);
    expect(room.join('carol', null, 0)).toBe('full');
    expect(room.join('bob', null, 0)).toBe(1);
    expect(room.join('alice', null, 0)).toBe(0);
    expect([room.view(0, 0).you, room.view(1, 0).you]).toEqual(['w', 'b']);
  });
  it('does not seat the creator twice', () => {
    const room = open();
    expect(room.join('alice', null, 0)).toBe(0);
    expect(room.view(0, 0).opponent).toBe('waiting');
  });
});

describe('moves', () => {
  it('needs an opponent, the right turn and a legal move', () => {
    expect(move(open(), 0, 'e2e4')).toEqual({ rejected: 'waiting' });
    const room = started();
    expect(move(room, 1, 'e7e5')).toEqual({ rejected: 'not-your-turn' });
    expect(move(room, 0, 'e2e5')).toEqual({ rejected: 'illegal' });
    expect(move(room, 0, 'e7e5')).toEqual({ rejected: 'illegal' });
    expect(room.data.game.moves).toEqual([]);
    expect(move(room, 0, 'e2e4')).toBe('changed');
    expect(room.view(0, 0).moves).toEqual(room.view(1, 0).moves);
  });
  it('does not play a resent move twice', () => {
    const room = started();
    move(room, 0, 'e2e4');
    expect(room.handle(0, { t: 'move', game: 1, ply: 0, uci: 'e2e4' }, 0)).toEqual({ rejected: 'out-of-date' });
    expect(room.data.game.moves).toEqual(['e2e4']);
  });
  it('stops at checkmate', () => {
    const room = started();
    playMate(room);
    expect(room.data.endedAt).toBe(0);
    expect(move(room, 0, 'a2a3')).toEqual({ rejected: 'over' });
    expect(act(room, 0, { t: 'resign' })).toEqual({ rejected: 'over' });
  });
  it('survives being stored and loaded mid-game', () => {
    const room = started();
    move(room, 0, 'e2e4');
    const back = new Room(JSON.parse(JSON.stringify(room.data)) as RoomData, T);
    expect(move(back, 0, 'd2d4')).toEqual({ rejected: 'not-your-turn' });
    expect(move(back, 1, 'c7c5')).toBe('changed');
  });
});

describe('draws and resignation', () => {
  it('records who resigned', () => {
    const room = started();
    act(room, 1, { t: 'resign' });
    expect(room.view(0, 0).declared).toEqual({ winner: 'w', reason: 'resignation' });
  });
  it('accepts a draw only from the player who was asked', () => {
    const room = started();
    expect(act(room, 1, { t: 'draw', action: 'accept' })).toEqual({ rejected: 'no-offer' });
    act(room, 0, { t: 'draw', action: 'offer' });
    expect([room.view(0, 0).drawOffer, room.view(1, 0).drawOffer]).toEqual(['you', 'opponent']);
    expect(act(room, 0, { t: 'draw', action: 'accept' })).toEqual({ rejected: 'no-offer' });
    act(room, 1, { t: 'draw', action: 'accept' });
    expect(room.view(0, 0).declared).toEqual({ winner: null, reason: 'agreement' });
  });
  it('allows one offer per position, and offers lapse when a move is played', () => {
    const room = started();
    act(room, 0, { t: 'draw', action: 'offer' });
    act(room, 1, { t: 'draw', action: 'decline' });
    expect(room.view(0, 0)).toMatchObject({ drawOffer: null, drawOffered: true });
    expect(act(room, 0, { t: 'draw', action: 'offer' })).toEqual({ rejected: 'already-offered' });
    move(room, 0, 'e2e4');
    expect(act(room, 0, { t: 'draw', action: 'offer' })).toBe('changed');
    move(room, 1, 'e7e5');
    expect(act(room, 1, { t: 'draw', action: 'accept' })).toEqual({ rejected: 'no-offer' });
  });
  it('treats two crossing offers as agreement', () => {
    const room = started();
    act(room, 0, { t: 'draw', action: 'offer' });
    act(room, 1, { t: 'draw', action: 'offer' });
    expect(room.view(0, 0).declared?.reason).toBe('agreement');
  });
});

describe('rematch', () => {
  it('starts when both agree, swaps colours, and ignores messages for the old game', () => {
    const room = started();
    expect(act(room, 0, { t: 'rematch' })).toEqual({ rejected: 'not-over' });
    playMate(room);
    act(room, 0, { t: 'rematch' });
    expect(room.view(1, 0).rematch).toEqual({ you: false, opponent: true });
    expect(act(room, 0, { t: 'rematch' })).toBe('ignored');
    act(room, 1, { t: 'rematch' });
    expect(room.view(0, 0)).toMatchObject({ game: 2, you: 'b', moves: [], declared: null, rematch: { you: false, opponent: false } });
    expect(room.handle(1, { t: 'resign', game: 1 }, 0)).toEqual({ rejected: 'old-game' });
    expect(move(room, 1, 'e2e4')).toBe('changed');
  });
});

describe('leaving and time limits', () => {
  it('lets a player claim the win only after the opponent has been gone long enough', () => {
    const room = started();
    expect(act(room, 0, { t: 'claim' }, 500)).toEqual({ rejected: 'too-early' });
    room.setOnline(1, false, 500);
    expect(room.view(0, 540)).toMatchObject({ opponent: 'away', claimInMs: 60 });
    expect(act(room, 0, { t: 'claim' }, 599)).toEqual({ rejected: 'too-early' });
    act(room, 0, { t: 'claim' }, 600);
    expect(room.view(0, 600).declared).toEqual({ winner: 'w', reason: 'abandonment' });
  });
  it('forgets the absence when the opponent returns', () => {
    const room = started();
    room.setOnline(1, false, 0);
    room.setOnline(1, true, 90);
    expect(room.view(0, 500)).toMatchObject({ opponent: 'online', claimInMs: null });
    expect(act(room, 0, { t: 'claim' }, 500)).toEqual({ rejected: 'too-early' });
  });
  it('does not count time away before the friend joined', () => {
    const room = open();
    room.join('bob', null, 900);
    expect(act(room, 1, { t: 'claim' }, 950)).toEqual({ rejected: 'too-early' });
  });
  it('expires invitations, idle games and finished games on their own schedules', () => {
    const room = open();
    expect(room.expiresAt()).toBe(1000);
    room.join('bob', null, 100);
    expect(room.expiresAt()).toBe(5100);
    move(room, 0, 'e2e4', 200);
    expect(room.expiresAt()).toBe(5200);
    act(room, 1, { t: 'resign' }, 300);
    expect(room.expiresAt()).toBe(800);
  });
  it('can be cancelled only while waiting', () => {
    expect(act(open(), 0, { t: 'cancel' })).toBe('closed');
    expect(act(started(), 0, { t: 'cancel' })).toEqual({ rejected: 'started' });
  });
});

describe('input checking', () => {
  it('drops anything that is not a proper message', () => {
    for (const bad of ['', '{', 'null', '[]', '{"t":"move"}', '{"t":"move","game":1,"ply":0,"uci":5}', '{"t":"draw","game":1,"action":"x"}', '{"t":"resign","game":-1}', `{"t":"check","x":"${'a'.repeat(300)}"}`]) {
      expect(parseMessage(bad), bad).toBeNull();
    }
    expect(parseMessage(new ArrayBuffer(4))).toBeNull();
    expect(parseMessage('{"t":"move","game":1,"ply":0,"uci":"e2e4"}')).toEqual({ t: 'move', game: 1, ply: 0, uci: 'e2e4' });
  });
  it('tidies room codes', () => {
    expect(parseRoomCode(' abc-234 ')).toBe('ABC234');
    for (const bad of ['', 'ABC23', 'ABC2345', 'ABC0O1', '../etc']) expect(parseRoomCode(bad)).toBeNull();
  });
});
