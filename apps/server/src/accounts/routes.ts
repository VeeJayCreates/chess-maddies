import type { Env } from '../env';
import { fail, json } from '../http';
import { leaderboard, nearestCity, searchCities, setCity } from './leaderboard';
import { reportName } from './names';
import { addComputerGame, claimGuestPoints } from './points';
import { changeProfile, deleteAccount, listGames, signOut } from './profile';
import { emailReady, finishGoogle, googleFromApp, googleReady, redeemTicket, sendCode, startGoogle, verifyCode } from './sign-in';
import { describeUser, signedInUser, type User } from './users';

/**
 * GET    /config                 which sign-in methods are set up
 * POST   /auth/email             { email }            send a code
 * POST   /auth/email/verify      { email, code }      -> { token }
 * GET    /auth/google            ?challenge&return    opens Google in the browser
 * GET    /auth/google/callback
 * POST   /auth/ticket            { ticket, verifier } -> { token }
 * POST   /auth/google/app        { idToken }          -> { token }, from Android's account picker
 * GET    /cities?q=              POST /cities/nearest { lat, lon }
 * Signed in:
 * GET | PATCH | DELETE /me       PUT | DELETE /me/city     GET /me/games?before=
 * POST   /me/claim               { key }              add points earned on this phone before signing in
 * POST   /me/computer-games      a ComputerGameRecord -> { points, me }
 * POST   /reports               { name }             report an offensive name
 * POST   /auth/sign-out          GET /leaderboard?scope=nearby|country|world
 */
const OPEN: Record<string, (request: Request, env: Env) => Promise<Response> | Response> = {
  'GET /config': (_, env) => json({ email: emailReady(env), google: googleReady(env), ...(googleReady(env) && { googleClientId: env.GOOGLE_CLIENT_ID }) }),
  'POST /auth/email': sendCode,
  'POST /auth/email/verify': verifyCode,
  'GET /auth/google': startGoogle,
  'GET /auth/google/callback': finishGoogle,
  'POST /auth/ticket': redeemTicket,
  'POST /auth/google/app': googleFromApp,
  'GET /cities': searchCities,
  'POST /cities/nearest': nearestCity,
};
const SIGNED_IN: Record<string, (request: Request, env: Env, user: User) => Promise<Response>> = {
  'GET /me': async (_, env, user) => json(await describeUser(env, user)),
  'PATCH /me': changeProfile,
  'DELETE /me': (_, env, user) => deleteAccount(env, user),
  'PUT /me/city': setCity,
  'DELETE /me/city': setCity,
  'GET /me/games': listGames,
  'POST /me/claim': claimGuestPoints,
  'POST /me/computer-games': addComputerGame,
  'POST /reports': reportName,
  'POST /auth/sign-out': signOut,
  'GET /leaderboard': leaderboard,
};

/** Answers account requests, or returns null if the path isn't one. */
export async function accountRoute(request: Request, env: Env, visitor: string): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  const route = `${request.method} ${pathname}`;
  const open = OPEN[route];
  const signedIn = SIGNED_IN[route];
  if (!open && !signedIn) return null;
  if (pathname.startsWith('/auth/') && !(await env.AUTH_LIMITER.limit({ key: visitor })).success) return fail('busy', 429);
  if (open) return open(request, env);
  const user = await signedInUser(request, env);
  return user ? signedIn!(request, env, user) : fail('signed-out', 401);
}

/** Runs once a day. */
export async function cleanUp(env: Env) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM sign_ins WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM points WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM login_codes WHERE sent_at < ?').bind(now - 24 * 60 * 60 * 1000),
  ]);
}
