// What the app and the server say to each other. Both import it, so they can't disagree.
import type { PlayerCard, RatingChange, UnratedReason } from './accounts';
import type { Color, SavedGame } from './types';

/** No 0/O or 1/I/L, so codes survive being read out loud. */
export const ROOM_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 6;
const ROOM_CODE = new RegExp(`^[${ROOM_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

/** Tidies what someone typed or pasted. Returns null if it can't be a room code. */
export function parseRoomCode(text: string): string | null {
  const code = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return ROOM_CODE.test(code) ? code : null;
}

/** A secret the device invents. Whoever holds it owns that seat in the room. */
export const PLAYER_KEY = /^[0-9a-f]{32}$/;

export type SideChoice = Color | 'random';

/** WebSocket subprotocol. The player's key is sent as a second one, which keeps it out of URLs. */
export const SOCKET_PROTOCOL = 'chess.v1';

export type ClientMessage =
  /** `game` and `ply` say which position the move is for, so a resent move can't play twice. */
  | { t: 'move'; game: number; ply: number; uci: string }
  | { t: 'resign'; game: number }
  | { t: 'draw'; game: number; action: 'offer' | 'accept' | 'decline' }
  | { t: 'claim'; game: number }
  | { t: 'rematch'; game: number }
  /** Asks whether the opponent is really still there. */
  | { t: 'check' }
  /** Closes a room nobody has joined. */
  | { t: 'cancel' };

export type ServerMessage =
  | { t: 'state'; room: RoomView }
  | { t: 'rejected'; reason: string }
  /** Sent just before closing, because the close itself can take seconds to arrive. */
  | { t: 'bye'; code: number };

/** The whole room as one player sees it. Sent on connecting and after every change. */
export interface RoomView {
  code: string;
  /** Goes up by one with each rematch. */
  game: number;
  you: Color;
  moves: string[];
  declared: SavedGame['declared'];
  opponent: 'waiting' | 'online' | 'away';
  /** Milliseconds until you may claim the win against an opponent who left, or null. */
  claimInMs: number | null;
  drawOffer: 'you' | 'opponent' | null;
  /** You have already offered a draw in this position. */
  drawOffered: boolean;
  rematch: { you: boolean; opponent: boolean };
  /** Null for someone playing without an account. */
  players: { you: PlayerCard | null; opponent: PlayerCard | null };
  rated: boolean;
  /** How the finished game changed the ratings, once it has been recorded. */
  ratingChange: { you: RatingChange; opponent: RatingChange } | null;
  /** Why a rated game didn't count after all. */
  unrated: UnratedReason | null;
  /** Points you earned, once the finished game has been recorded. */
  points: number | null;
}

export type JoinError = 'not-found' | 'full' | 'busy' | 'bad-request';

/** Why the server closed a connection. The app reconnects after `stale` and `flood`, not the others. */
export const CLOSE = { replaced: 4001, stale: 4002, flood: 4008, badKey: 4403, gone: 4404 } as const;
