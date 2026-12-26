import type { AccountError, JoinError } from '@chess/core';

// No cookies are used, so letting any site call this gives it nothing it couldn't do itself.
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE',
  'Access-Control-Allow-Headers': 'content-type, authorization',
  'Access-Control-Max-Age': '86400',
};

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { ...CORS, 'cache-control': 'no-store' } });
export const fail = (error: JoinError | AccountError, status: number) => json({ error }, status);

export const MAX_BODY = 1000;

/** Reads a small JSON object, or returns null. */
export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get('content-length') ?? Infinity) > MAX_BODY) return null;
  const body = await request.json().catch(() => null);
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
}

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (bytes: number) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const hash = async (text: string) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
