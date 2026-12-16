import type { APIRoute } from 'astro';
import { productById } from '../../../../data/products';
import { json, requireAdmin } from '../../../../lib/auth';
import { getOverrides, saveOverrides } from '../../../../lib/catalog';
import { buildCustomProduct, mergeCatalog, parseIngredients, parseName, parsePickupDays, parsePickupHours, setOrderDisabledEdit, parsePrice, parseWeight, parseWeighted, sameWeighted, setAllergenEdit, weightedOf, type ProductEdit } from '../../../../lib/catalog-core';
import { remove } from '../../../../lib/storage';

export const prerender = false;

/**
 * Úprava produktu.
 *  - Vestavěný produkt: lze měnit cenu (`price`), název (`name`), váhu (`weight`) složení (`ingredients`), alergeny (`allergens`, pole čísel 1–14) a nastavení prodeje na váhu (`weighted`: { isWeighted, defaultWeightGrams, minWeightGrams, pricePerKg }), dny vyzvednutí (`pickupDays`, čísla 0–6; prázdné = bez omezení) a omezení času (`pickupHours`: [{ day, from, to }]), „dočasně nelze objednat“ (`orderDisabled`: boolean); `null` vrátí výchozí hodnotu,
 *    prázdná váha = bez váhy. Id ani adresa kategorie se nemění, takže zůstávají platné odkazy i položky v košíku.
 *  - Produkt přidaný v administraci: lze měnit vše (name, weight, isWeighted, defaultWeightGrams, minWeightGrams, pricePerKg, category, price, ingredients, allergens, note).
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

  const base = productById.get(id);
  if (base) {
    // Cena
    if (body.price === null) {
      delete overrides.prices[id];
    } else if (body.price !== undefined) {
      const price = parsePrice(body.price);
      if (price === null) return json({ ok: false, error: 'Zadejte cenu v Kč (větší než 0).' }, 400);
      overrides.prices[id] = price;
    }

    // Název a váha (id a slug zůstávají)
    const edit: ProductEdit = { ...overrides.edits[id] };
    if (body.name === null) {
      delete edit.name;
    } else if (body.name !== undefined) {
      const name = parseName(body.name);
      if (name === null) return json({ ok: false, error: 'Zadejte název produktu (alespoň 2 znaky).' }, 400);
      if (name === base.name) delete edit.name;
      else edit.name = name;
    }
    if (body.weight === null) {
      delete edit.weight;
    } else if (body.weight !== undefined) {
      const weight = parseWeight(body.weight);
      if (weight === (base.weight ?? '')) delete edit.weight;
      else edit.weight = weight;
    }
    if (body.ingredients === null) {
      delete edit.ingredients;
    } else if (body.ingredients !== undefined) {
      const ingredients = parseIngredients(body.ingredients);
      if (ingredients === base.ingredients) delete edit.ingredients;
      else edit.ingredients = ingredients;
    }
    if (body.weighted === null) {
      delete edit.weighted;
    } else if (body.weighted !== undefined) {
      const parsed = parseWeighted(body.weighted);
      if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400);
      if (sameWeighted(parsed.settings, weightedOf(base))) delete edit.weighted;
      else edit.weighted = parsed.settings;
    }
    if (body.pickupDays === null) {
      delete edit.pickupDays;
    } else if (body.pickupDays !== undefined) {
      const days = parsePickupDays(body.pickupDays);
      if (days.length) edit.pickupDays = days;
      else delete edit.pickupDays;
    }
    if (body.pickupHours === null) {
      delete edit.pickupHours;
    } else if (body.pickupHours !== undefined) {
      const hours = parsePickupHours(body.pickupHours);
      if (hours.length) edit.pickupHours = hours;
      else delete edit.pickupHours;
    }
    if (body.orderDisabled === true) edit.orderDisabled = true;
    else if (body.orderDisabled === false || body.orderDisabled === null) delete edit.orderDisabled;
    if (Object.keys(edit).length) overrides.edits[id] = edit;
    else delete overrides.edits[id];

    // Alergeny (null = výchozí; pole čísel 1–14 = přepsat; prázdné pole = bez alergenů)
    if (body.allergens === null) {
      if (overrides.edits[id]) {
        delete overrides.edits[id].allergens;
        if (!Object.keys(overrides.edits[id]).length) delete overrides.edits[id];
      }
    } else if (body.allergens !== undefined) {
      if (!Array.isArray(body.allergens)) return json({ ok: false, error: 'Alergeny musí být seznam čísel 1–14.' }, 400);
      setAllergenEdit(overrides, base, body.allergens as number[]);
    }

    await saveOverrides(overrides);
    const product = mergeCatalog(overrides).find((p) => p.id === id)!;
    return json({ ok: true, product, isDefault: product.price === base.price && product.name === base.name && product.weight === base.weight && product.ingredients === base.ingredients && product.allergens.join(',') === base.allergens.join(',') && sameWeighted(weightedOf(product), weightedOf(base)) && !product.pickupDays?.length && !product.pickupHours?.length && !product.orderDisabled });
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
  delete overrides.photos[id];
  await saveOverrides(overrides);
  await remove('product-images', id).catch((err) => console.error('[admin] smazání fotky selhalo:', err));
  return json({ ok: true });
};
