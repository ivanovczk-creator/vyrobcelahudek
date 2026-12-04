import {
  ALLERGENS,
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
 *  - `custom`  – nové produkty přidané v administraci.
 * Tento soubor neobsahuje nic závislého na serveru, takže ho používá server i prohlížeč.
 */
export interface CatalogOverrides {
  prices: Record<string, number>;
  custom: Product[];
}

export const emptyOverrides = (): CatalogOverrides => ({ prices: {}, custom: [] });

export const MAX_PRICE = 100_000;

/** Platná cena: kladné číslo do 100 000 Kč, zaokrouhlené na haléře; jinak `null`. */
export function parsePrice(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value.replace(',', '.')) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > MAX_PRICE) return null;
  return Math.round(n * 100) / 100;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const multiline = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export interface ProductInput {
  name?: unknown;
  category?: unknown;
  price?: unknown;
  ingredients?: unknown;
  allergens?: unknown;
  note?: unknown;
}

/** Zvaliduje data produktu z administrace. Vrací hotový produkt, nebo českou chybovou hlášku. */
export function buildCustomProduct(id: string, input: ProductInput): { ok: true; product: Product } | { ok: false; error: string } {
  const name = text(input.name, 80);
  if (name.length < 2) return { ok: false, error: 'Zadejte název produktu (alespoň 2 znaky).' };

  if (typeof input.category !== 'string' || !categoryById.has(input.category as CategoryId)) {
    return { ok: false, error: 'Vyberte kategorii.' };
  }

  const price = parsePrice(input.price);
  if (price === null) return { ok: false, error: `Zadejte cenu v Kč (větší než 0, nejvýše ${MAX_PRICE.toLocaleString('cs-CZ')}).` };

  const allergensRaw = Array.isArray(input.allergens) ? input.allergens : [];
  const allergens = [...new Set(allergensRaw.filter((n): n is number => Number.isInteger(n) && n in ALLERGENS))].sort((a, b) => a - b);

  const note = multiline(input.note, 300);
  return {
    ok: true,
    product: {
      id,
      name,
      category: input.category as CategoryId,
      price,
      ingredients: multiline(input.ingredients, 600),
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
  const r = raw as { prices?: unknown; custom?: unknown };

  if (r.prices && typeof r.prices === 'object') {
    for (const [id, value] of Object.entries(r.prices as Record<string, unknown>)) {
      const price = parsePrice(value);
      if (price !== null) out.prices[id] = price;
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

/** Výsledný katalog: výchozí produkty s upravenými cenami + přidané produkty (řazeno podle kategorií). */
export function mergeCatalog(overrides: CatalogOverrides): Product[] {
  const base = defaultProducts.map((p) => (overrides.prices[p.id] !== undefined ? { ...p, price: overrides.prices[p.id] } : p));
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
