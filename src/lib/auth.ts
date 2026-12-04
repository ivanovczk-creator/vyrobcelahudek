/**
 * Jednoduché přihlášení do administrace.
 *
 * - Heslo se kontroluje proti proměnné prostředí ADMIN_PASSWORD (není v kódu ani v repozitáři).
 * - Po přihlášení dostane prohlížeč cookie `admin_session` = `<expirace>.<HMAC-SHA256>`;
 *   podpis se počítá z ADMIN_PASSWORD, takže změna hesla všechny relace okamžitě zneplatní.
 * - Cookie je HttpOnly, SameSite=Lax a Secure.
 */
import type { APIContext, AstroCookies } from 'astro';
import { env } from './env';

export const SESSION_COOKIE = 'admin_session';
const SESSION_SECONDS = 60 * 60 * 12; // 12 hodin

const encoder = new TextEncoder();

export const adminPassword = (): string | undefined => env('ADMIN_PASSWORD')?.trim() || undefined;

const toHex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function hmacKey(secret: string, usage: 'sign' | 'verify') {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

async function sign(secret: string, message: string): Promise<string> {
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), encoder.encode(message));
  return toHex(sig);
}

/** Porovnání hesla v konstantním čase (porovnávají se hashe stejné délky). */
export async function passwordMatches(candidate: string): Promise<boolean> {
  const secret = adminPassword();
  if (!secret) return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(candidate)),
    crypto.subtle.digest('SHA-256', encoder.encode(secret)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function createSessionToken(now = Date.now()): Promise<string> {
  const secret = adminPassword();
  if (!secret) throw new Error('ADMIN_PASSWORD není nastaveno.');
  const exp = Math.floor(now / 1000) + SESSION_SECONDS;
  return `${exp}.${await sign(secret, `admin-session:${exp}`)}`;
}

export async function verifySessionToken(token: string | undefined, now = Date.now()): Promise<boolean> {
  const secret = adminPassword();
  if (!secret || !token) return false;
  const [expStr, sigHex, ...rest] = token.split('.');
  if (rest.length || !expStr || !sigHex || !/^\d{1,12}$/.test(expStr)) return false;
  if (Number(expStr) <= Math.floor(now / 1000)) return false;
  const sig = fromHex(sigHex);
  if (!sig) return false;
  // crypto.subtle.verify porovnává podpis v konstantním čase.
  return crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), sig, encoder.encode(`admin-session:${expStr}`));
}

export function setSessionCookie(cookies: AstroCookies, token: string) {
  cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    path: '/',
    maxAge: SESSION_SECONDS,
  });
}

export function clearSessionCookie(cookies: AstroCookies) {
  cookies.delete(SESSION_COOKIE, { path: '/', httpOnly: true, sameSite: 'lax', secure: true });
}

export const isAuthed = (cookies: AstroCookies) => verifySessionToken(cookies.get(SESSION_COOKIE)?.value);

/** Ochrana proti CSRF: zápisové požadavky musí přijít ze stejného originu (kromě toho je cookie SameSite=Lax). */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true; // např. same-origin požadavky bez hlavičky Origin
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });

export { json };

/**
 * Pro zápisové admin endpointy: vrátí chybovou odpověď (401/403), nebo `null`, pokud je vše v pořádku.
 * Použití: `const denied = await requireAdmin(ctx); if (denied) return denied;`
 */
export async function requireAdmin({ request, cookies }: Pick<APIContext, 'request' | 'cookies'>): Promise<Response | null> {
  if (!adminPassword()) return json({ ok: false, error: 'Administrace není nastavena (chybí ADMIN_PASSWORD).' }, 503);
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Neplatný původ požadavku.' }, 403);
  if (!(await isAuthed(cookies))) return json({ ok: false, error: 'Nejste přihlášeni.' }, 401);
  return null;
}
