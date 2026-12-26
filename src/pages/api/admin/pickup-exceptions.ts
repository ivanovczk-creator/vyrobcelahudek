import type { APIRoute } from 'astro';
import { json, requireAdmin } from '../../../lib/auth';
import { parsePickupExceptions } from '../../../lib/pickup-exceptions';
import { getStoredPickupExceptions, setPickupExceptions } from '../../../lib/storage';

export const prerender = false;

/** Zkrácené vyzvednutí v konkrétní den uložené v administraci (pevné z konfigurace sem nepatří). */
export const GET: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;
  return json(await getStoredPickupExceptions());
};

/** Přepíše celý seznam: tělo je pole `{ date: "2026-12-31", from: "08:00", to: "10:00" }`. */
const save: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  let body: unknown;
  try {
    const text = await ctx.request.text();
    if (text.length > 100_000) return json({ ok: false, error: 'Požadavek je příliš velký.' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: 'Neplatný požadavek.' }, 400);
  }

  if (!Array.isArray(body) || body.length > 500) return json({ ok: false, error: 'Očekává se seznam výjimek.' }, 400);
  const list = parsePickupExceptions(body);
  if (list.length !== new Set(body.map((b) => (b as { date?: unknown })?.date)).size) {
    return json({ ok: false, error: 'Zkontrolujte data a časy (od musí být dříve než do, formát HH:MM).' }, 400);
  }
  await setPickupExceptions(list);
  return json({ ok: true, exceptions: list });
};

export const PUT = save;
export const POST = save;
