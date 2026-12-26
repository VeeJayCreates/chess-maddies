import { LEADERBOARD_SIZE, type City, type LeaderboardEntry, type LeaderboardScope } from '@chess/core';
import type { Env } from '../env';
import { fail, json, readBody } from '../http';
import { describeUser, type User } from './users';

const tileOf = (lat: number, lon: number) => (Math.floor(lat) + 90) * 360 + Math.floor(lon) + 180;

/** A tile and its neighbours: everywhere within about 110 km, and up to twice that. */
export function tilesAround(tile: number): number[] {
  const row = Math.floor(tile / 360);
  const col = tile % 360;
  // Tiles get narrower towards the poles, so take more of them.
  const reach = Math.min(5, Math.ceil(1 / Math.max(0.2, Math.cos(((row - 89.5) * Math.PI) / 180)) - 0.01));
  const tiles: number[] = [];
  for (let r = Math.max(0, row - 1); r <= Math.min(179, row + 1); r++) {
    for (let c = -reach; c <= reach; c++) tiles.push(r * 360 + ((col + c + 360) % 360));
  }
  return tiles;
}

export async function searchCities(request: Request, env: Env): Promise<Response> {
  const text = (new URL(request.url).searchParams.get('q') ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  if (text.length < 2 || text.length > 40) return json({ cities: [] });
  const { results } = await env.DB.prepare(
    'SELECT id, name, country FROM cities WHERE search >= ?1 AND search < ?2 ORDER BY population DESC LIMIT 12',
  )
    .bind(text, `${text}\u{10FFFF}`)
    .all<City>();
  return json({ cities: results });
}

/** The nearest city to a rough position. The position is used for this lookup and never stored. */
export async function nearestCity(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request);
  const [lat, lon] = [body?.lat, body?.lon];
  if (typeof lat !== 'number' || typeof lon !== 'number' || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return fail('bad-request', 400);
  }
  const tiles = tilesAround(tileOf(Math.min(lat, 89.9), Math.min(lon, 179.9)));
  const { results } = await env.DB.prepare(
    `SELECT id, name, country, lat, lon FROM cities WHERE tile IN (${tiles.map(() => '?').join(',')})`,
  )
    .bind(...tiles)
    .all<City & { lat: number; lon: number }>();
  const narrow = Math.cos((lat * Math.PI) / 180);
  const distance = (c: { lat: number; lon: number }) => {
    const east = Math.abs(c.lon - lon);
    return (c.lat - lat) ** 2 + (Math.min(east, 360 - east) * narrow) ** 2;
  };
  const best = results.sort((a, b) => distance(a) - distance(b))[0];
  return best ? json({ city: { id: best.id, name: best.name, country: best.country } }) : fail('not-found', 404);
}

/** Choosing a city puts the player on leaderboards. Clearing it takes them off. */
export async function setCity(request: Request, env: Env, user: User): Promise<Response> {
  const id = request.method === 'DELETE' ? null : (await readBody(request))?.cityId;
  let place: { tile: number; country: string } | null = null;
  if (id !== null) {
    if (typeof id !== 'number') return fail('bad-request', 400);
    place = await env.DB.prepare('SELECT tile, country FROM cities WHERE id = ?').bind(id).first();
    if (!place) return fail('not-found', 404);
  }
  await env.DB.prepare('UPDATE users SET city_id = ?, tile = ?, country = ? WHERE id = ?')
    .bind(id, place?.tile ?? null, place?.country ?? null, user.id)
    .run();
  return json(await describeUser(env, { ...user, city_id: id, tile: place?.tile ?? null, country: place?.country ?? null }));
}

type Row = Omit<LeaderboardEntry, 'rank' | 'you'> & { id: string };
const cache = new Map<string, { at: number; rows: Row[] }>();
const CACHE_MS = 30_000;

/** You should see your own change at once, so a saved list that disagrees about you isn't reused. */
function isWrongAbout(rows: Row[], user: User): boolean {
  const shown = rows.find((r) => r.id === user.id);
  if (shown) return user.city_id === null || shown.name !== user.username || shown.points !== user.points;
  return user.city_id !== null && user.points > 0 && (rows.length < LEADERBOARD_SIZE || user.points > rows.at(-1)!.points);
}

/** The database charges for every row it looks at, so each list has an index in the right order. */
async function topPlayers(env: Env, scope: LeaderboardScope, user: User): Promise<Row[]> {
  const places = scope === 'nearby' ? tilesAround(user.tile!) : scope === 'country' ? [user.country] : [];
  const where =
    scope === 'nearby' ? `tile IN (${places.map(() => '?').join(',')})`
    : scope === 'country' ? 'country = ?'
    : 'city_id IS NOT NULL';
  // The 0 is written out, not bound, so SQLite can use the indexes that leave out players without points.
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.username AS name, u.avatar, u.points, r.rating
     FROM (SELECT id, username, avatar, points FROM users WHERE ${where} AND points > 0 ORDER BY points DESC LIMIT ${LEADERBOARD_SIZE}) u
     LEFT JOIN ratings r ON r.user_id = u.id AND r.mode = 'standard'
     ORDER BY u.points DESC`,
  )
    .bind(...places)
    .all<Row>();
  return results;
}

export async function leaderboard(request: Request, env: Env, user: User): Promise<Response> {
  const scope = new URL(request.url).searchParams.get('scope') as LeaderboardScope;
  if (scope !== 'nearby' && scope !== 'country' && scope !== 'world') return fail('bad-request', 400);
  if (scope !== 'world' && user.tile === null) return fail('no-city', 409);

  const place = scope === 'nearby' ? user.tile : scope === 'country' ? user.country : null;
  const key = `${scope}:${place}`;
  let list = cache.get(key);
  if (!list || Date.now() - list.at > CACHE_MS || isWrongAbout(list.rows, user)) {
    list = { at: Date.now(), rows: await topPlayers(env, scope, user) };
    if (cache.size > 200) cache.clear();
    cache.set(key, list);
  }
  // Only what's shown leaves the server: no ids and no places.
  const entries = list.rows.map(({ id, ...row }, i): LeaderboardEntry => ({ rank: i + 1, ...row, you: id === user.id }));
  return json({ entries });
}
