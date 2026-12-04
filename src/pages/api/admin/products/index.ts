import type { APIRoute } from 'astro';
import { json, requireAdmin } from '../../../../lib/auth';
import { getOverrides, saveOverrides } from '../../../../lib/catalog';
import { buildCustomProduct, newProductId } from '../../../../lib/catalog-core';

export const prerender = false;

const MAX_CUSTOM_PRODUCTS = 300;

/** Přidá nový produkt (tělo: name, category, price, ingredients?, allergens?, note?). */
export const POST: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    const text = await ctx.request.text();
    if (text.length > 20_000) return json({ ok: false, error: 'Požadavek je příliš velký.' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: 'Neplatný požadavek.' }, 400);
  }

  const overrides = await getOverrides();
  if (overrides.custom.length >= MAX_CUSTOM_PRODUCTS) {
    return json({ ok: false, error: 'Dosažen maximální počet přidaných produktů.' }, 400);
  }

  const built = buildCustomProduct(newProductId(String(body?.name ?? '')), body ?? {});
  if (!built.ok) return json({ ok: false, error: built.error }, 400);

  overrides.custom.push(built.product);
  await saveOverrides(overrides);
  return json({ ok: true, product: built.product });
};
