import { USERNAME } from '@chess/core';
import type { Env } from '../env';
import { fail, json, readBody } from '../http';
import type { User } from './users';

/**
 * Only words that don't turn up inside ordinary names. "shit" is in Harshit and "nazi" is in Nazir,
 * so players report those instead.
 */
const BLOCKED = [
  'fuck', 'bullshit', 'cunt', 'bitch', 'asshole', 'whore', 'slut', 'pussy', 'penis', 'vagina', 'pornhub', 'pornstar',
  'nigger', 'nigga', 'faggot', 'retard', 'rapist', 'pedophile', 'hitler',
  'chutiya', 'madarchod', 'bhenchod', 'behenchod', 'bhosdi', 'gandu',
];
/** Names that would look like they speak for the app. */
const OFFICIAL = /^(admin|moderator|support|official)|chessmaddies/;
const LOOKALIKES: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', _: '' };

export function nameAllowed(name: string): boolean {
  const plain = name.toLowerCase().replace(/[013457_]/g, (c) => LOOKALIKES[c]!);
  return !OFFICIAL.test(plain) && !BLOCKED.some((word) => plain.includes(word));
}

export const randomName = () => `Player${String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, '0')}`;
const RANDOM_NAME = /^Player\d{6}$/;

/** This many different players replace a name, so nobody has to watch a list for it to be dealt with. */
const REPORTS_TO_REPLACE = 3;
const REPORTS_A_DAY = 10;

export async function reportName(request: Request, env: Env, user: User): Promise<Response> {
  const name = (await readBody(request))?.name;
  if (typeof name !== 'string' || !USERNAME.test(name)) return fail('bad-request', 400);
  const other = await env.DB.prepare('SELECT id, username FROM users WHERE username = ?').bind(name).first<{ id: string; username: string }>();
  if (!other || other.id === user.id) return fail('not-found', 404);
  if (RANDOM_NAME.test(other.username)) return json({ ok: true });

  const now = Date.now();
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM name_reports WHERE reporter_id = ? AND reported_at > ?')
    .bind(user.id, now - 24 * 60 * 60 * 1000)
    .first<number>('n');
  if (today! >= REPORTS_A_DAY) return fail('busy', 429);
  await env.DB.prepare('INSERT OR IGNORE INTO name_reports (user_id, name, reporter_id, reported_at) VALUES (?, ?, ?, ?)')
    .bind(other.id, other.username, user.id, now)
    .run();
  const reports = await env.DB.prepare('SELECT COUNT(*) AS n FROM name_reports WHERE user_id = ? AND name = ?')
    .bind(other.id, other.username)
    .first<number>('n');
  for (let attempt = 0; reports! >= REPORTS_TO_REPLACE && attempt < 5; attempt++) {
    const changed = await env.DB.prepare('UPDATE OR IGNORE users SET username = ? WHERE id = ? AND username = ?')
      .bind(randomName(), other.id, other.username)
      .run();
    if (changed.meta.changes > 0) {
      await env.DB.prepare('DELETE FROM name_reports WHERE user_id = ?').bind(other.id).run();
      break;
    }
  }
  return json({ ok: true });
}
