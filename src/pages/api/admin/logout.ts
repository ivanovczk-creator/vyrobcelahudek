import type { APIRoute } from 'astro';
import { clearSessionCookie, isSameOrigin, json } from '../../../lib/auth';

export const prerender = false;

export const POST: APIRoute = ({ request, cookies }) => {
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Neplatný původ požadavku.' }, 403);
  clearSessionCookie(cookies);
  return json({ ok: true });
};
