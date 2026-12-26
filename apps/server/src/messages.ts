import type { ClientMessage } from '@chess/core';

const isGame = (n: unknown) => Number.isInteger(n) && (n as number) > 0;

/** Checks a message from a client, which could be anything at all. */
export function parseMessage(raw: string | ArrayBuffer): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const game = m.game as number;
  switch (m.t) {
    case 'check':
    case 'cancel':
      return { t: m.t };
    case 'resign':
    case 'claim':
    case 'rematch':
      return isGame(game) ? { t: m.t, game } : null;
    case 'draw':
      return isGame(game) && (m.action === 'offer' || m.action === 'accept' || m.action === 'decline')
        ? { t: 'draw', game, action: m.action }
        : null;
    case 'move':
      return isGame(game) && Number.isInteger(m.ply) && typeof m.uci === 'string' && m.uci.length <= 5
        ? { t: 'move', game, ply: m.ply as number, uci: m.uci }
        : null;
    default:
      return null;
  }
}
