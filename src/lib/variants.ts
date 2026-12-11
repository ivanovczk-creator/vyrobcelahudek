import type { Product } from '../data/products';

/**
 * Varianty balení / gramáže (např. salát „150 g“ a „1 kg“) – společné pro server i prohlížeč.
 *
 * Produkt má vždy „základní balení“ (jeho vlastní váha a cena) a volitelně další varianty (`product.variants`).
 * Každá kombinace produkt + varianta je v košíku samostatná položka s klíčem `id@varianta`
 * (základní balení má klíč jen `id`, takže starší košíky zůstávají platné).
 */
export const KEY_SEP = '@';

/** Označení základního balení, když produkt nemá vyplněnou váhu. */
export const BASE_PACK_LABEL = 'Základní';

/** Pravidlo pro id varianty (část klíče košíku): malá písmena, číslice a pomlčka. */
export const VARIANT_ID_RE = /^[a-z0-9-]{1,24}$/;

export const lineKey = (id: string, variantId?: string): string => (variantId ? `${id}${KEY_SEP}${variantId}` : id);

export function parseKey(key: string): { id: string; variantId: string } {
  const i = key.indexOf(KEY_SEP);
  return i < 0 ? { id: key, variantId: '' } : { id: key.slice(0, i), variantId: key.slice(i + 1) };
}

export interface PackOption {
  /** Id varianty; prázdný řetězec = základní balení. */
  id: string;
  /** Označení balení, např. „150 g“ nebo „1 kg“. */
  label: string;
  price: number;
}

export const hasVariants = (p: Pick<Product, 'variants'>): boolean => (p.variants?.length ?? 0) > 0;

/** Všechna balení produktu: základní + varianty (vždy alespoň jedno). */
export function packOptions(p: Pick<Product, 'weight' | 'price' | 'variants'>): PackOption[] {
  return [
    { id: '', label: p.weight || BASE_PACK_LABEL, price: p.price },
    ...(p.variants ?? []).map((v) => ({ id: v.id, label: v.label, price: v.price })),
  ];
}

export const findPack = (p: Pick<Product, 'weight' | 'price' | 'variants'>, variantId = ''): PackOption | undefined =>
  packOptions(p).find((o) => o.id === variantId);
