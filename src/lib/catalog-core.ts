import {
  parseAllergens,
  PLACEHOLDER_IMAGE,
  categoryById,
  products as defaultProducts,
  sortByCategory,
  type CategoryId,
  type Product,
  type ProductVariant,
} from '../data/products';
import { VARIANT_ID_RE } from './variants';

/**
 * Katalog = výchozí produkty ze `src/data/products.ts` + úpravy z administrace (Netlify Blobs):
 *  - `prices`  – přepsané ceny (id → Kč) u libovolného produktu,
 *  - `edits`   – přepsaný název, váha (gramáž), složení, alergeny a/nebo varianty balení výchozích produktů
 *                 (id → { name?, weight?, ingredients?, allergens?, variants? }); id ani slug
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
  /** Další balení (gramáž) s vlastní cenou. */
  variants?: ProductVariant[];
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
export const MAX_VARIANTS = 12;
export const MAX_VARIANT_LABEL = 30;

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

/**
 * Varianty balení z administrace: pole { id?, label, price }. Úplně prázdné řádky se přeskočí;
 * štítek bez ceny (nebo naopak), duplicitní štítky a příliš mnoho variant jsou chyba.
 * Chybějící / neplatné id se vytvoří z názvu (např. „1 kg“ → „1-kg“).
 */
export function parseVariants(value: unknown): { ok: true; variants: ProductVariant[] } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, variants: [] };
  if (!Array.isArray(value)) return { ok: false, error: 'Varianty balení musí být seznam.' };

  const variants: ProductVariant[] = [];
  const labels = new Set<string>();
  const ids = new Set<string>();
  const slug = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 16);

  // Nejdřív zarezervujeme ids, která už existují, aby nová varianta nepřebrala cizí id.
  for (const raw of value) {
    const id = (raw as { id?: unknown })?.id;
    if (typeof id === 'string' && VARIANT_ID_RE.test(id)) ids.add(id);
  }
  const taken = new Set<string>();

  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const v = raw as { id?: unknown; label?: unknown; price?: unknown };
    const label = text(v.label, MAX_VARIANT_LABEL);
    const priceEmpty = v.price === undefined || v.price === null || (typeof v.price === 'string' && v.price.trim() === '');
    if (!label && priceEmpty) continue;
    if (!label) return { ok: false, error: 'U varianty balení chybí název (např. „1 kg“).' };
    const price = parsePrice(v.price);
    if (price === null) return { ok: false, error: `Zadejte cenu varianty „${label}“ (větší než 0).` };
    const key = label.toLowerCase();
    if (labels.has(key)) return { ok: false, error: `Varianta „${label}“ je zadaná dvakrát.` };
    labels.add(key);

    let id = typeof v.id === 'string' && VARIANT_ID_RE.test(v.id) && !taken.has(v.id) ? v.id : '';
    if (!id) {
      const base = slug(label) || 'v';
      id = base;
      for (let n = 2; ids.has(id) || taken.has(id); n++) id = `${base}-${n}`;
    }
    taken.add(id);
    ids.add(id);
    variants.push({ id, label, price });
  }
  if (variants.length > MAX_VARIANTS) return { ok: false, error: `Nejvýše ${MAX_VARIANTS} variant balení.` };
  return { ok: true, variants };
}

/** Složení: volný víceřádkový text (max. 600 znaků), může být prázdné. */
export const parseIngredients = (value: unknown): string => multiline(value, MAX_INGREDIENTS);

export interface ProductInput {
  name?: unknown;
  weight?: unknown;
  category?: unknown;
  price?: unknown;
  ingredients?: unknown;
  allergens?: unknown;
  variants?: unknown;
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

  const parsedVariants = parseVariants(input.variants);
  if (!parsedVariants.ok) return parsedVariants;
  const variants = parsedVariants.variants;

  const note = multiline(input.note, 300);
  return {
    ok: true,
    product: {
      id,
      name,
      category: input.category as CategoryId,
      price,
      ...(weight ? { weight } : {}),
      ...(variants.length ? { variants } : {}),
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
      const v = value as { name?: unknown; weight?: unknown; ingredients?: unknown; allergens?: unknown; variants?: unknown };
      const edit: ProductEdit = {};
      const name = parseName(v.name);
      if (name !== null) edit.name = name;
      if (typeof v.weight === 'string') edit.weight = parseWeight(v.weight);
      if (typeof v.ingredients === 'string') edit.ingredients = parseIngredients(v.ingredients);
      if (Array.isArray(v.allergens)) edit.allergens = parseAllergens(v.allergens);
      const variants = parseVariants(v.variants);
      if (variants.ok && variants.variants.length) edit.variants = variants.variants;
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
  if (edit?.variants?.length) out.variants = edit.variants.map((v) => ({ ...v }));
  return out;
}

/** Výsledný katalog: výchozí produkty s úpravami (cena, název, váha, složení, alergeny, varianty balení) + přidané produkty (řazeno podle kategorií). */
export function mergeCatalog(overrides: CatalogOverrides): Product[] {
  const base = defaultProducts.map((p) => applyEdits(p, overrides));
  const custom = overrides.custom.map((p) => (overrides.prices[p.id] !== undefined ? { ...p, price: overrides.prices[p.id] } : p));
  return sortByCategory([...base, ...custom]);
}

/**
 * Nastaví alergeny výchozího produktu v override záznamu (hodnota shodná s výchozí se neukládá).
 * Používá se při jednotlivé i hromadné úpravě v administraci.
 */
export function setAllergenEdit(overrides: CatalogOverrides, base: Product, allergens: readonly number[]): void {
  const list = parseAllergens([...allergens]);
  const edit: ProductEdit = { ...overrides.edits[base.id] };
  if (list.join(',') === base.allergens.join(',')) delete edit.allergens;
  else edit.allergens = list;
  if (Object.keys(edit).length) overrides.edits[base.id] = edit;
  else delete overrides.edits[base.id];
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
