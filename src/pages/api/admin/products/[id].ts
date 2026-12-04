import type { APIRoute } from 'astro';
import { productById } from '../../../../data/products';
import { json, requireAdmin } from '../../../../lib/auth';
import { getOverrides, saveOverrides } from '../../../../lib/catalog';
import { buildCustomProduct, parsePrice } from '../../../../lib/catalog-core';
import { remove } from '../../../../lib/storage';

export const prerender = false;

/**
 * Úprava produktu.
 *  - Vestavěný produkt: lze měnit jen cenu (`price`); `price: null` vrátí výchozí cenu.
 *  - Produkt přidaný v administraci: lze měnit vše (name, category, price, ingredients, allergens, note).
 */
export const PUT: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const id = ctx.params.id ?? '';
  let body: Record<string, unknown>;
  try {
    const text = await ctx.request.text();
    if (text.length > 20_000) return json({ ok: false, error: 'Požadavek je příliš velký.' }, 413);
    body = JSON.parse(text) ?? {};
  } catch {
    return json({ ok: false, error: 'Neplatný požadavek.' }, 400);
  }

  const overrides = await getOverrides();

  if (productById.has(id)) {
    if (body.price === null) {
      delete overrides.prices[id];
    } else {
      const price = parsePrice(body.price);
      if (price === null) return json({ ok: false, error: 'Zadejte cenu v Kč (větší než 0).' }, 400);
      overrides.prices[id] = price;
    }
    await saveOverrides(overrides);
    return json({ ok: true, price: overrides.prices[id] ?? productById.get(id)!.price, isDefault: overrides.prices[id] === undefined });
  }

  const index = overrides.custom.findIndex((p) => p.id === id);
  if (index === -1) return json({ ok: false, error: 'Neznámý produkt.' }, 404);

  const built = buildCustomProduct(id, { ...overrides.custom[index], ...body });
  if (!built.ok) return json({ ok: false, error: built.error }, 400);

  overrides.custom[index] = built.product;
  delete overrides.prices[id]; // cena je přímo součástí produktu
  await saveOverrides(overrides);
  return json({ ok: true, product: built.product });
};

/** Smaže produkt přidaný v administraci (včetně jeho fotky). Vestavěné produkty smazat nelze. */
export const DELETE: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const id = ctx.params.id ?? '';
  if (productById.has(id)) return json({ ok: false, error: 'Vestavěný produkt nelze smazat.' }, 400);

  const overrides = await getOverrides();
  const index = overrides.custom.findIndex((p) => p.id === id);
  if (index === -1) return json({ ok: false, error: 'Neznámý produkt.' }, 404);

  overrides.custom.splice(index, 1);
  delete overrides.prices[id];
  await saveOverrides(overrides);
  await remove('product-images', id).catch((err) => console.error('[admin] smazání fotky selhalo:', err));
  return json({ ok: true });
};
