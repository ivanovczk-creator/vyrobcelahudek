import type { APIRoute } from 'astro';
import { json, requireAdmin } from '../../../lib/auth';
import { MAX_SPECIAL_DAYS, parseSpecialDays } from '../../../lib/special-days';
import { getStoredSpecialDays, setSpecialDays } from '../../../lib/storage';

export const prerender = false;

/** Svátky, dovolená a zkrácené vyzvednutí uložené v administraci (pevné z konfigurace sem nepatří). */
export const GET: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;
  return json(await getStoredSpecialDays());
};

/**
 * Přepíše celý seznam. Položka: `{ from, to, kind: 'closed' | 'hours', open?, close?, note?, yearly? }`
 * (data `RRRR-MM-DD`, časy `HH:MM`).
 */
const save: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  let body: unknown;
  try {
    const text = await ctx.request.text();
    if (text.length > 200_000) return json({ ok: false, error: 'Požadavek je příliš velký.' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: 'Neplatný požadavek.' }, 400);
  }

  if (!Array.isArray(body) || body.length > MAX_SPECIAL_DAYS) return json({ ok: false, error: 'Očekává se seznam dnů.' }, 400);
  const list = parseSpecialDays(body);
  // Neplatná položka (špatné datum / čas, „od“ po „do“) se nesmí potichu ztratit.
  if (list.length !== body.length) return json({ ok: false, error: 'Zkontrolujte data a časy (začátek musí být dříve než konec, formát HH:MM).' }, 400);
  await setSpecialDays(list);
  return json({ ok: true, specialDays: list });
};

export const PUT = save;
export const POST = save;
