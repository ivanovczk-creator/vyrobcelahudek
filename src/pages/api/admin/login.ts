import type { APIRoute } from 'astro';
import { adminPassword, createSessionToken, isSameOrigin, json, passwordMatches, setSessionCookie } from '../../../lib/auth';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!adminPassword()) {
    return json({ ok: false, error: 'Administrace není nastavena (chybí proměnná ADMIN_PASSWORD).' }, 503);
  }
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Neplatný původ požadavku.' }, 403);

  let password = '';
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body.password === 'string') password = body.password.slice(0, 200);
  } catch {
    return json({ ok: false, error: 'Neplatný požadavek.' }, 400);
  }

  if (!(await passwordMatches(password))) {
    // Zpomalení případného hádání hesla.
    await new Promise((resolve) => setTimeout(resolve, 800));
    return json({ ok: false, error: 'Nesprávné heslo.' }, 401);
  }

  setSessionCookie(cookies, await createSessionToken());
  return json({ ok: true });
};
