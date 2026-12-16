import type { Product } from '../data/products';

/**
 * Prodej na váhu (saláty, pomazánky) – společné pro server i prohlížeč.
 *
 * Produkt s `isWeighted` má výchozí krabičku (`defaultWeightGrams` za základní cenu `price`) a zákazník
 * může zvolit libovolnou celou gramáž od `minWeightGrams`. Cena se vždy počítá z katalogu:
 *  - je-li vyplněná `pricePerKg`, je to `gramy × pricePerKg / 1000`,
 *  - jinak poměrně ze základní ceny: `gramy / defaultWeightGrams × price`.
 * Výchozí krabička stojí vždy přesně základní cenu.
 *
 * Saláty a pomazánky (kategorie `BOX_CATEGORY`) se prodávají jen v pevných krabičkách: výchozí krabička
 * produktu (130 g, tuňáková 125 g; jeho cena je přímo `price`) a dále `BOX_SIZES` (250 / 500 / 1000 g; cena =
 * `pricePerKg` × gramy). Jiná gramáž je neplatná.
 *
 * V košíku je každá gramáž samostatná položka s klíčem `id@gramy`; výchozí krabička má klíč jen `id`
 * (takže starší košíky zůstávají platné a „+“ na kartě se sloučí s volbou stejné gramáže v detailu).
 */
export const KEY_SEP = '@';

/** Největší povolená gramáž jedné položky (20 kg). */
export const MAX_WEIGHT_GRAMS = 20_000;
/** Výchozí minimální objednávka v gramech. */
export const DEFAULT_MIN_WEIGHT_GRAMS = 100;
/** Krok tlačítek −/+ v detailu produktu. */
export const WEIGHT_STEP_GRAMS = 50;
/** Rychlé volby v detailu (kromě výchozí krabičky). */
export const QUICK_WEIGHTS = [250, 500, 1000] as const;

/** Kategorie, jejíž vážené produkty se prodávají jen v pevných krabičkách. */
export const BOX_CATEGORY = 'pomazanky-salaty';
/** Společné krabičky (g) u salátů a pomazánek; k nim přibývá výchozí krabička produktu. */
export const BOX_SIZES: readonly number[] = [250, 500, 1000];

type BoxFields = Pick<Product, 'category' | 'isWeighted' | 'defaultWeightGrams'>;
type WeightedFields = Pick<Product, 'price' | 'isWeighted' | 'defaultWeightGrams' | 'minWeightGrams' | 'pricePerKg'>;

const round2 = (n: number) => Math.round(n * 100) / 100;

export const isWeighted = (p: Pick<Product, 'isWeighted' | 'defaultWeightGrams'>): boolean =>
  p.isWeighted === true && Number.isInteger(p.defaultWeightGrams) && (p.defaultWeightGrams as number) > 0;

/** Povolené krabičky u salátů a pomazánek (vzestupně, bez duplicit); `null` = libovolná gramáž (nebo produkt není vážený). */
export const boxSizesOf = (p: BoxFields): readonly number[] | null =>
  isWeighted(p) && p.category === BOX_CATEGORY ? [...new Set([p.defaultWeightGrams as number, ...BOX_SIZES])].sort((a, b) => a - b) : null;

/** „130 / 250 / 500 / 1000 g“ – text místo váhy u salátů a pomazánek. */
export const boxWeightText = (p: BoxFields): string => `${(boxSizesOf(p) ?? []).join(' / ')} g`;

export const defaultGrams = (p: Pick<Product, 'defaultWeightGrams'>): number => p.defaultWeightGrams as number;
/** Gramáž, kterou dostane zákazník po stisku „+“ na kartě (výchozí krabička). */
export const startGrams = (p: BoxFields): number => defaultGrams(p);
export const minGrams = (p: Pick<Product, 'minWeightGrams'>): number => p.minWeightGrams ?? DEFAULT_MIN_WEIGHT_GRAMS;

/** „340 g“, „1 250 g“ (s nedělitelnou mezerou). */
export const formatGrams = (grams: number): string => `${grams.toLocaleString('cs-CZ')}\u00a0g`;

/** Celé číslo v gramech v povoleném rozsahu produktu. */
export const isValidGrams = (p: BoxFields & Pick<Product, 'minWeightGrams'>, grams: unknown): grams is number => {
  const box = boxSizesOf(p);
  if (box) return typeof grams === 'number' && box.includes(grams);
  return typeof grams === 'number' && Number.isInteger(grams) && grams >= minGrams(p) && grams <= MAX_WEIGHT_GRAMS;
};

/** Cena za zadanou gramáž (v Kč, na haléře). */
export function priceForGrams(p: WeightedFields, grams: number): number {
  // Výchozí krabička má vlastní (v administraci nastavitelnou) cenu, ostatní gramáže se počítají z ceny za 1 kg
  // (bez ní poměrně z ceny krabičky).
  if (grams === defaultGrams(p)) return p.price;
  return p.pricePerKg ? round2((grams * p.pricePerKg) / 1000) : round2((grams / defaultGrams(p)) * p.price);
}

/** Cena za 1 kg (zadaná, nebo dopočtená z ceny výchozí krabičky). */
export const pricePerKgOf = (p: WeightedFields): number => p.pricePerKg ?? round2((p.price / defaultGrams(p)) * 1000);

/** Cena zobrazená na kartě a ve výpisech: u vážených produktů cena základní krabičky (u salátů a pomazánek 250 g). */
export const listPrice = (p: Product): number => (isWeighted(p) ? (resolveLine(p)?.unitPrice ?? p.price) : p.price);

/** Klíč položky v košíku: `id` (běžný produkt a výchozí krabička) nebo `id@gramy`. */
export const cartKey = (p: BoxFields & Pick<Product, 'id'>, grams?: number | null): string =>
  isWeighted(p) && grams != null && grams !== startGrams(p) ? `${p.id}${KEY_SEP}${grams}` : p.id;

export function parseKey(key: string): { id: string; grams: number | null; valid: boolean } {
  const i = key.indexOf(KEY_SEP);
  if (i < 0) return { id: key, grams: null, valid: true };
  const tail = key.slice(i + 1);
  return /^\d{1,6}$/.test(tail) ? { id: key.slice(0, i), grams: Number(tail), valid: true } : { id: key.slice(0, i), grams: null, valid: false };
}

export interface ResolvedLine {
  /** Gramáž jen u produktů prodávaných na váhu. */
  grams?: number;
  /** Cena za jednu položku (u vážených za zvolenou gramáž). */
  unitPrice: number;
  /** Označení gramáže: „340 g“ u vážených, jinak váha produktu (může být prázdná). */
  label: string;
}

/**
 * Cena a označení položky pro produkt a (volitelně) gramáž; `null`, pokud je kombinace neplatná
 * (gramáž u produktu bez prodeje na váhu, příliš malá / velká / neceločíselná gramáž).
 */
export function resolveLine(p: Product, grams?: number | null): ResolvedLine | null {
  if (!isWeighted(p)) return grams == null ? { unitPrice: p.price, label: p.weight ?? '' } : null;
  const g = grams ?? startGrams(p);
  if (!isValidGrams(p, g)) return null;
  return { grams: g, unitPrice: priceForGrams(p, g), label: formatGrams(g) };
}
