import type { APIRoute } from 'astro';
import { json, requireAdmin } from '../../../lib/auth';
import { isValidISO } from '../../../lib/dates';
import { getBlockedDates, setBlockedDates } from '../../../lib/storage';

export const prerender = false;

/** Zablokovaná data (jen pro přihlášeného admina; veřejná verze je /api/availability). */
export const GET: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;
  return json(await getBlockedDates());
};

/** Přepíše celý seznam: tělo je pole ISO dat, např. ["2026-12-24", "2026-12-25"]. */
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

  const list = Array.isArray(body) ? body : (body as { dates?: unknown } | null)?.dates;
  if (!Array.isArray(list) || list.length > 2000 || !list.every((d) => typeof d === 'string' && isValidISO(d))) {
    return json({ ok: false, error: 'Očekává se pole dat ve formátu RRRR-MM-DD.' }, 400);
  }

  const dates = [...new Set(list as string[])].sort();
  await setBlockedDates(dates);
  return json({ ok: true, dates });
};

export const PUT = save;
export const POST = save;
