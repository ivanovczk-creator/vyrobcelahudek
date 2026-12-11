import type { APIRoute } from 'astro';
import { parseAllergens } from '../../../../data/allergens';
import { productById } from '../../../../data/products';
import { json, requireAdmin } from '../../../../lib/auth';
import { getOverrides, saveOverrides } from '../../../../lib/catalog';
import { mergeCatalog, setAllergenEdit } from '../../../../lib/catalog-core';

export const prerender = false;

const MAX_IDS = 200;

/**
 * Hromadná úprava alergenů: nastaví stejnou sadu alergenů všem uvedeným produktům najednou (jeden zápis do úložiště).
 * Tělo: { ids: string[], allergens: number[] } – prázdné pole `allergens` alergeny u všech vymaže.
 * Vrací aktuální podobu upravených produktů.
 */
export const POST: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  let body: { ids?: unknown; allergens?: unknown };
  try {
    const text = await ctx.request.text();
    if (text.length > 20_000) return json({ ok: false, error: 'Požadavek je příliš velký.' }, 413);
    body = JSON.parse(text) ?? {};
  } catch {
    return json({ ok: false, error: 'Neplatný požadavek.' }, 400);
  }

  if (!Array.isArray(body.ids) || body.ids.length === 0 || body.ids.length > MAX_IDS || !body.ids.every((i) => typeof i === 'string')) {
    return json({ ok: false, error: 'Vyberte alespoň jeden produkt.' }, 400);
  }
  if (!Array.isArray(body.allergens)) return json({ ok: false, error: 'Alergeny musí být seznam čísel 1–14.' }, 400);

  const ids = [...new Set(body.ids as string[])];
  const allergens = parseAllergens(body.allergens);
  const overrides = await getOverrides();

  const customIndex = new Map(overrides.custom.map((p, i) => [p.id, i]));
  for (const id of ids) {
    const base = productById.get(id);
    if (base) {
      setAllergenEdit(overrides, base, allergens);
    } else if (customIndex.has(id)) {
      overrides.custom[customIndex.get(id)!] = { ...overrides.custom[customIndex.get(id)!], allergens };
    } else {
      return json({ ok: false, error: `Neznámý produkt: ${id}.` }, 404);
    }
  }

  await saveOverrides(overrides);
  const wanted = new Set(ids);
  const products = mergeCatalog(overrides).filter((p) => wanted.has(p.id));
  return json({ ok: true, products });
};
