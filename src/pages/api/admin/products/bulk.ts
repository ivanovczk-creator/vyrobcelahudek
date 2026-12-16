import type { APIRoute } from 'astro';
import { parseAllergens } from '../../../../data/allergens';
import { productById } from '../../../../data/products';
import { json, requireAdmin } from '../../../../lib/auth';
import { getOverrides, saveOverrides } from '../../../../lib/catalog';
import { mergeCatalog, parsePickupDays, parsePickupHours, setAllergenEdit, setOrderDisabledEdit, setPickupDaysEdit } from '../../../../lib/catalog-core';

export const prerender = false;

const MAX_IDS = 200;

/**
 * Hromadná úprava produktů: nastaví stejné hodnoty všem uvedeným produktům najednou (jeden zápis do úložiště).
 * Tělo: { ids: string[], allergens?: number[], pickupDays?: number[] } – alespoň jedna z hodnot.
 *  - `allergens` nahradí alergeny (prázdné pole = alergeny u všech vymaže),
 *  - `orderDisabled` (boolean) zapne / vypne „dočasně nelze objednat“,
 *  - `pickupDays` (čísla 0–6) a `pickupHours` ([{ day, from, to }]) nahradí dny a časy vyzvednutí (prázdné = bez omezení).
 * Vrací aktuální podobu upravených produktů.
 */
export const POST: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  let body: { ids?: unknown; allergens?: unknown; pickupDays?: unknown; pickupHours?: unknown; orderDisabled?: unknown };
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
  if (body.allergens !== undefined && !Array.isArray(body.allergens)) return json({ ok: false, error: 'Alergeny musí být seznam čísel 1–14.' }, 400);
  if (body.pickupDays !== undefined && !Array.isArray(body.pickupDays)) return json({ ok: false, error: 'Dny vyzvednutí musí být seznam čísel 0–6.' }, 400);
  if (body.orderDisabled !== undefined && typeof body.orderDisabled !== 'boolean') return json({ ok: false, error: 'Dostupnost musí být true / false.' }, 400);
  if (body.allergens === undefined && body.pickupDays === undefined && body.orderDisabled === undefined) return json({ ok: false, error: 'Není co uložit.' }, 400);

  const ids = [...new Set(body.ids as string[])];
  const allergens = body.allergens === undefined ? undefined : parseAllergens(body.allergens as number[]);
  const pickupDays = body.pickupDays === undefined ? undefined : parsePickupDays(body.pickupDays);
  const pickupHours = parsePickupHours(body.pickupHours);
  const overrides = await getOverrides();

  const customIndex = new Map(overrides.custom.map((p, i) => [p.id, i]));
  for (const id of ids) {
    const base = productById.get(id);
    if (base) {
      if (allergens) setAllergenEdit(overrides, base, allergens);
      if (pickupDays) setPickupDaysEdit(overrides, base, pickupDays, pickupHours);
      if (body.orderDisabled !== undefined) setOrderDisabledEdit(overrides, base, body.orderDisabled as boolean);
    } else if (customIndex.has(id)) {
      const i = customIndex.get(id)!;
      const next = { ...overrides.custom[i] };
      if (allergens) next.allergens = allergens;
      if (pickupDays) {
        if (pickupDays.length) next.pickupDays = pickupDays;
        else delete next.pickupDays;
        if (pickupHours.length) next.pickupHours = pickupHours;
        else delete next.pickupHours;
      }
      if (body.orderDisabled !== undefined) {
        if (body.orderDisabled) next.orderDisabled = true;
        else delete next.orderDisabled;
      }
      overrides.custom[i] = next;
    } else {
      return json({ ok: false, error: `Neznámý produkt: ${id}.` }, 404);
    }
  }

  await saveOverrides(overrides);
  const wanted = new Set(ids);
  const products = mergeCatalog(overrides).filter((p) => wanted.has(p.id));
  return json({ ok: true, products });
};
