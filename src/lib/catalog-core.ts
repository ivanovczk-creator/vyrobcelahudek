import {
  parseAllergens,
  PLACEHOLDER_IMAGE,
  categoryById,
  products as defaultProducts,
  sortByCategory,
  type CategoryId,
  type Product,
} from '../data/products';

/**
 * Katalog = výchozí produkty ze `src/data/products.ts` + úpravy z administrace (Netlify Blobs):
 *  - `prices`  – přepsané ceny (id → Kč) u libovolného produktu,
 *  - `edits`   – přepsaný název, váha (gramáž) a/nebo složení výchozích produktů (id → { name?, weight?, ingredients?, allergens? }); id ani slug
 *                 se tím nemění, takže zůstávají platné odkazy, SEO i položky v košíku,
 *  - `custom`  – nové produkty přidané v administraci (název a váha jsou přímo součástí produktu).
 * Tento soubor neobsahuje nic závislého na serveru, takže ho používá server i prohlížeč.
 */
/** Úprava textových údajů výchozího produktu. Prázdná `weight` / `ingredients` = hodnotu záměrně skrýt (u produktu, který ji má ve výchozích datech). */
export interface ProductEdit {
  name?: string;
  weight?: string;
  ingredients?: string;
  /** Čísla alergenů 1–14 (prázdné pole = bez alergenů). */
  allergens?: number[];
}

export interface CatalogOverrides {
  prices: Record<string, number>;
  edits: Record<string, ProductEdit>;
  custom: Product[];
}

export const emptyOverrides = (): CatalogOverrides => ({ prices: {}, edits: {}, custom: [] });

export const MAX_NAME = 80;
export const MAX_WEIGHT = 30;
export const MAX_INGREDIENTS = 600;

export const MAX_PRICE = 100_000;

/** Platná cena: kladné číslo do 100 000 Kč, zaokrouhlené na haléře; jinak `null`. */
export function parsePrice(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value.replace(',', '.')) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > MAX_PRICE) return null;
  return Math.round(n * 100) / 100;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const multiline = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Název produktu: 2–80 znaků (bílé znaky se sjednotí); jinak `null`. */
export function parseName(value: unknown): string | null {
  const name = text(value, MAX_NAME);
  return name.length >= 2 ? name : null;
}

/** Váha / gramáž jako volný text (max. 30 znaků); prázdný řetězec = bez váhy. */
export const parseWeight = (value: unknown): string => text(value, MAX_WEIGHT);

/** Složení: volný víceřádkový text (max. 600 znaků), může být prázdné. */
export const parseIngredients = (value: unknown): string => multiline(value, MAX_INGREDIENTS);

export interface ProductInput {
  name?: unknown;
  weight?: unknown;
  category?: unknown;
  price?: unknown;
  ingredients?: unknown;
  allergens?: unknown;
  note?: unknown;
}

/** Zvaliduje data produktu z administrace. Vrací hotový produkt, nebo českou chybovou hlášku. */
export function buildCustomProduct(id: string, input: ProductInput): { ok: true; product: Product } | { ok: false; error: string } {
  const name = parseName(input.name);
  if (name === null) return { ok: false, error: 'Zadejte název produktu (alespoň 2 znaky).' };
  const weight = parseWeight(input.weight);

  if (typeof input.category !== 'string' || !categoryById.has(input.category as CategoryId)) {
    return { ok: false, error: 'Vyberte kategorii.' };
  }

  const price = parsePrice(input.price);
  if (price === null) return { ok: false, error: `Zadejte cenu v Kč (větší než 0, nejvýše ${MAX_PRICE.toLocaleString('cs-CZ')}).` };

  const allergens = parseAllergens(input.allergens);

  const note = multiline(input.note, 300);
  return {
    ok: true,
    product: {
      id,
      name,
      category: input.category as CategoryId,
      price,
      ...(weight ? { weight } : {}),
      ingredients: parseIngredients(input.ingredients),
      allergens,
      image: PLACEHOLDER_IMAGE,
      ...(note ? { note } : {}),
      custom: true,
    },
  };
}

/** Pojistka proti poškozenému záznamu v úložišti: neplatné části se zahodí, zbytek zůstane. */
export function normalizeOverrides(raw: unknown): CatalogOverrides {
  const out = emptyOverrides();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as { prices?: unknown; edits?: unknown; custom?: unknown };

  if (r.prices && typeof r.prices === 'object') {
    for (const [id, value] of Object.entries(r.prices as Record<string, unknown>)) {
      const price = parsePrice(value);
      if (price !== null) out.prices[id] = price;
    }
  }

  if (r.edits && typeof r.edits === 'object') {
    const known = new Set(defaultProducts.map((p) => p.id));
    for (const [id, value] of Object.entries(r.edits as Record<string, unknown>)) {
      if (!known.has(id) || !value || typeof value !== 'object') continue;
      const v = value as { name?: unknown; weight?: unknown; ingredients?: unknown; allergens?: unknown };
      const edit: ProductEdit = {};
      const name = parseName(v.name);
      if (name !== null) edit.name = name;
      if (typeof v.weight === 'string') edit.weight = parseWeight(v.weight);
      if (typeof v.ingredients === 'string') edit.ingredients = parseIngredients(v.ingredients);
      if (Array.isArray(v.allergens)) edit.allergens = parseAllergens(v.allergens);
      if (Object.keys(edit).length) out.edits[id] = edit;
    }
  }

  if (Array.isArray(r.custom)) {
    const seen = new Set(defaultProducts.map((p) => p.id));
    for (const item of r.custom) {
      const id = typeof (item as Product)?.id === 'string' ? (item as Product).id : '';
      if (!id || seen.has(id)) continue;
      const built = buildCustomProduct(id, item as ProductInput);
      if (built.ok) {
        seen.add(id);
        out.custom.push(built.product);
      }
    }
  }
  return out;
}

/** Použije přepsaný název, váhu a cenu na výchozí produkt (id, kategorie, složení… zůstávají). */
function applyEdits(p: Product, overrides: CatalogOverrides): Product {
  const edit = overrides.edits[p.id];
  const price = overrides.prices[p.id];
  if (!edit && price === undefined) return p;
  const out: Product = { ...p };
  if (price !== undefined) out.price = price;
  if (edit?.name) out.name = edit.name;
  if (edit?.weight !== undefined) {
    if (edit.weight) out.weight = edit.weight;
    else delete out.weight;
  }
  if (edit?.ingredients !== undefined) out.ingredients = edit.ingredients;
  if (edit?.allergens !== undefined) out.allergens = [...edit.allergens];
  return out;
}

/** Výsledný katalog: výchozí produkty s úpravami (cena, název, váha, složení) + přidané produkty (řazeno podle kategorií). */
export function mergeCatalog(overrides: CatalogOverrides): Product[] {
  const base = defaultProducts.map((p) => applyEdits(p, overrides));
  const custom = overrides.custom.map((p) => (overrides.prices[p.id] !== undefined ? { ...p, price: overrides.prices[p.id] } : p));
  return sortByCategory([...base, ...custom]);
}

/** Stabilní id nového produktu: `x-<název bez diakritiky>-<4 náhodné znaky>` (vyhovuje pravidlům klíče v úložišti). */
export function newProductId(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 4);
  return `x-${slug || 'produkt'}-${rand}`;
}
