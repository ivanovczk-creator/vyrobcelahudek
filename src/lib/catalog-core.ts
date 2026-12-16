import {
  parseAllergens,
  PLACEHOLDER_IMAGE,
  categoryById,
  products as defaultProducts,
  sortByCategory,
  type CategoryId,
  type PickupHours,
  type Product,
} from '../data/products';
import { DEFAULT_MIN_WEIGHT_GRAMS, MAX_WEIGHT_GRAMS, boxSizesOf, boxWeightText, isWeighted } from './weighted';

/**
 * Katalog = výchozí produkty ze `src/data/products.ts` + úpravy z administrace (Netlify Blobs):
 *  - `prices`  – přepsané ceny (id → Kč) u libovolného produktu,
 *  - `edits`   – přepsaný název, váha (gramáž), složení, alergeny a/nebo nastavení prodeje na váhu výchozích produktů
 *                 (id → { name?, weight?, ingredients?, allergens?, weighted? }); id ani slug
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
  /** Nastavení prodeje na váhu (přepisuje všechna čtyři pole najednou). */
  weighted?: WeightedSettings;
  /** Dny v týdnu (0–6), kdy lze produkt vyzvednout (jen neprázdné pole; bez omezení se neukládá). */
  pickupDays?: number[];
  pickupHours?: PickupHours[];
  orderDisabled?: boolean;
}

/** Nastavení prodeje na váhu; u `isWeighted: false` ostatní pole chybí. */
export interface WeightedSettings {
  isWeighted: boolean;
  defaultWeightGrams?: number;
  minWeightGrams?: number;
  pricePerKg?: number;
}

export interface CatalogOverrides {
  prices: Record<string, number>;
  edits: Record<string, ProductEdit>;
  custom: Product[];
  /** Produkty s fotkou nahranou v administraci: id → čas nahrání (ms). Slouží jako verze v URL fotky (dlouhá cache). */
  photos: Record<string, number>;
}

export const emptyOverrides = (): CatalogOverrides => ({ prices: {}, edits: {}, custom: [], photos: {} });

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

/** Celé číslo gramů 1–20 000 (číslo nebo číselný řetězec); jinak `null`. */
export function parseGrams(value: unknown): number | null {
  const n = typeof value === 'string' && /^\s*\d{1,6}\s*$/.test(value) ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_WEIGHT_GRAMS ? n : null;
}

const blank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

/**
 * Nastavení prodeje na váhu z administrace: { isWeighted, defaultWeightGrams, minWeightGrams?, pricePerKg? }.
 * Při zapnutí je povinná váha výchozí krabičky (celé gramy); minimum bez zadání = 100 g (nejvýše váha krabičky);
 * cena za 1 kg je volitelná (jinak se počítá poměrně z ceny krabičky).
 */
export function parseWeighted(value: unknown): { ok: true; settings: WeightedSettings } | { ok: false; error: string } {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  if (v.isWeighted !== true && v.isWeighted !== 'true') return { ok: true, settings: { isWeighted: false } };

  const max = MAX_WEIGHT_GRAMS.toLocaleString('cs-CZ');
  const defaultWeightGrams = parseGrams(v.defaultWeightGrams);
  if (defaultWeightGrams === null) return { ok: false, error: `Zadejte váhu výchozí krabičky v gramech (celé číslo 1–${max}).` };

  let minWeightGrams = Math.min(DEFAULT_MIN_WEIGHT_GRAMS, defaultWeightGrams);
  if (!blank(v.minWeightGrams)) {
    const min = parseGrams(v.minWeightGrams);
    if (min === null) return { ok: false, error: `Minimální váha musí být celé číslo gramů 1–${max}.` };
    if (min > defaultWeightGrams) return { ok: false, error: 'Minimální váha nesmí být větší než váha výchozí krabičky.' };
    minWeightGrams = min;
  }

  const settings: WeightedSettings = { isWeighted: true, defaultWeightGrams, minWeightGrams };
  if (!blank(v.pricePerKg)) {
    const pricePerKg = parsePrice(v.pricePerKg);
    if (pricePerKg === null) return { ok: false, error: 'Cena za 1 kg musí být číslo větší než 0 (nebo ji nechte prázdnou).' };
    settings.pricePerKg = pricePerKg;
  }
  return { ok: true, settings };
}

/** Nastavení prodeje na váhu, jak ho má produkt právě teď. */
export const weightedOf = (p: Pick<Product, 'isWeighted' | 'defaultWeightGrams' | 'minWeightGrams' | 'pricePerKg'>): WeightedSettings =>
  isWeighted(p)
    ? {
        isWeighted: true,
        defaultWeightGrams: p.defaultWeightGrams,
        minWeightGrams: p.minWeightGrams ?? DEFAULT_MIN_WEIGHT_GRAMS,
        ...(p.pricePerKg ? { pricePerKg: p.pricePerKg } : {}),
      }
    : { isWeighted: false };

export const sameWeighted = (a: WeightedSettings, b: WeightedSettings): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Přenese nastavení prodeje na váhu na produkt (původní hodnoty se nejdřív odstraní). */
function setWeighted(p: Product, w: WeightedSettings): void {
  delete p.isWeighted;
  delete p.defaultWeightGrams;
  delete p.minWeightGrams;
  delete p.pricePerKg;
  if (!w.isWeighted) {
    p.isWeighted = false; // výslovně vypnuto (jinak by se u salátů a pomazánek odvodilo z názvu)
    return;
  }
  p.isWeighted = true;
  p.defaultWeightGrams = w.defaultWeightGrams;
  p.minWeightGrams = w.minWeightGrams;
  if (w.pricePerKg) p.pricePerKg = w.pricePerKg;
}

/** Gramáž na konci názvu („Tuňáková pomazánka 125g“, „… 1,5 kg“) – u vážených produktů se nezobrazuje dvakrát. */
const TRAILING_WEIGHT = /[\s,–-]*\b\d+(?:[.,]\d+)?\s*(?:g|kg|gr)\.?\s*$/i;

/**
 * Vážené produkty: váha krabičky se bere z `defaultWeightGrams` (údaj o gramáži v názvu by byl duplicitní
 * a mohl by se rozcházet se skutečností, proto se z konce názvu odstraní).
 */
/** Gramáž na konci textu („130 g“, „… 130g“, „1,5 kg“) v gramech; jinak `null`. */
function gramsFromText(text: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g)\.?\s*$/i.exec(text.trim());
  if (!m) return null;
  const grams = Number(m[1].replace(',', '.')) * (m[2].toLowerCase() === 'kg' ? 1000 : 1);
  return Number.isInteger(grams) && grams >= 1 && grams <= MAX_WEIGHT_GRAMS ? grams : null;
}

function finalizeWeighted(product: Product): Product {
  let p = product;
  // Produkt přidaný v administraci do „Pomazánek a salátů“, u kterého prodej na váhu nikdo výslovně nenastavil
  // (zapnuto / vypnuto), se prodává na váhu stejně jako ostatní; výchozí krabička se vezme z váhy nebo názvu („… 130g“).
  if (p.custom && p.isWeighted === undefined && p.category === 'pomazanky-salaty') {
    const grams = gramsFromText(p.weight ?? '') ?? gramsFromText(p.name);
    if (grams) p = { ...p, isWeighted: true, defaultWeightGrams: grams, minWeightGrams: Math.min(DEFAULT_MIN_WEIGHT_GRAMS, grams) };
  }
  if (!isWeighted(p)) return p;
  const name = p.name.replace(TRAILING_WEIGHT, '').trim();
  const weight = boxSizesOf(p) ? boxWeightText(p) : `${p.defaultWeightGrams} g`;
  return { ...p, name: name.length >= 2 ? name : p.name, weight };
}

/** Čas HH:MM (i H:MM) → „HH:MM“; jinak `null`. */
function parseClock(value: unknown): string | null {
  const m = typeof value === 'string' ? /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim()) : null;
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

/**
 * Omezení času vyzvednutí z administrace: pole { day, from, to }. Prázdné „od“ = od půlnoci, prázdné „do“ = do půlnoci;
 * záznam bez obou časů nebo s „od“ ≥ „do“ se zahodí. Jeden záznam na den (poslední platí), seřazeno podle dne.
 */
export function parsePickupHours(value: unknown): PickupHours[] {
  if (!Array.isArray(value)) return [];
  const byDay = new Map<number, PickupHours>();
  for (const v of value) {
    const o = (v ?? {}) as { day?: unknown; from?: unknown; to?: unknown };
    const day = Number(o.day);
    const fromRaw = typeof o.from === 'string' ? o.from.trim() : '';
    const toRaw = typeof o.to === 'string' ? o.to.trim() : '';
    if (!Number.isInteger(day) || day < 0 || day > 6 || (!fromRaw && !toRaw)) continue;
    const from = fromRaw ? parseClock(fromRaw) : '00:00';
    const to = toRaw ? parseClock(toRaw) : '23:59';
    if (!from || !to || from >= to) continue;
    byDay.set(day, { day, from, to });
  }
  return [...byDay.values()].sort((a, b) => a.day - b.day);
}

/** Dny vyzvednutí z administrace: seznam čísel 0–6 (bez duplicit, seřazený). Všech 7 dní nebo nic = bez omezení (`[]`). */
export function parsePickupDays(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const days = [...new Set(value.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b);
  return days.length === 7 ? [] : days;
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
  pickupDays?: unknown;
  pickupHours?: unknown;
  orderDisabled?: unknown;
  isWeighted?: unknown;
  defaultWeightGrams?: unknown;
  minWeightGrams?: unknown;
  pricePerKg?: unknown;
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

  // Bez zadaného `isWeighted` (starší záznamy) se nic nenastavuje; u salátů a pomazánek ho případně odvodí finalizeWeighted.
  const weighted = input.isWeighted === undefined ? null : parseWeighted(input);
  if (weighted && !weighted.ok) return weighted;
  const pickupDays = parsePickupDays(input.pickupDays);
  const pickupHours = parsePickupHours(input.pickupHours);
  const orderDisabled = input.orderDisabled === true || input.orderDisabled === 'true';

  const note = multiline(input.note, 300);
  const product: Product = {
    id,
    name,
    category: input.category as CategoryId,
    price,
    ...(weight ? { weight } : {}),
    ingredients: parseIngredients(input.ingredients),
    allergens,
    image: PLACEHOLDER_IMAGE,
    ...(pickupDays.length ? { pickupDays } : {}),
    ...(pickupHours.length ? { pickupHours } : {}),
    ...(orderDisabled ? { orderDisabled: true } : {}),
    ...(note ? { note } : {}),
    custom: true,
  };
  if (weighted?.ok) setWeighted(product, weighted.settings);
  return { ok: true, product: finalizeWeighted(product) };
}

/** Pojistka proti poškozenému záznamu v úložišti: neplatné části se zahodí, zbytek zůstane. */
export function normalizeOverrides(raw: unknown): CatalogOverrides {
  const out = emptyOverrides();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as { prices?: unknown; edits?: unknown; custom?: unknown; photos?: unknown };

  if (r.photos && typeof r.photos === 'object') {
    for (const [id, value] of Object.entries(r.photos as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) out.photos[id] = value;
    }
  }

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
      const v = value as { name?: unknown; weight?: unknown; ingredients?: unknown; allergens?: unknown; weighted?: unknown; pickupDays?: unknown; pickupHours?: unknown; orderDisabled?: unknown };
      const edit: ProductEdit = {};
      const name = parseName(v.name);
      if (name !== null) edit.name = name;
      if (typeof v.weight === 'string') edit.weight = parseWeight(v.weight);
      if (typeof v.ingredients === 'string') edit.ingredients = parseIngredients(v.ingredients);
      if (Array.isArray(v.allergens)) edit.allergens = parseAllergens(v.allergens);
      if (v.weighted !== undefined) {
        const weighted = parseWeighted(v.weighted);
        if (weighted.ok) edit.weighted = weighted.settings;
      }
      const pickupDays = parsePickupDays(v.pickupDays);
      if (pickupDays.length) edit.pickupDays = pickupDays;
      const pickupHours = parsePickupHours(v.pickupHours);
      if (pickupHours.length) edit.pickupHours = pickupHours;
      if (v.orderDisabled === true) edit.orderDisabled = true;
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
  if (edit?.weighted) setWeighted(out, edit.weighted);
  if (edit?.pickupDays?.length) out.pickupDays = [...edit.pickupDays];
  if (edit?.pickupHours?.length) out.pickupHours = edit.pickupHours.map((h) => ({ ...h }));
  if (edit?.orderDisabled) out.orderDisabled = true;
  return out;
}

/** Výsledný katalog: výchozí produkty s úpravami (cena, název, váha, složení, alergeny, prodej na váhu) + přidané produkty (řazeno podle kategorií). */
export function mergeCatalog(overrides: CatalogOverrides): Product[] {
  const withPhoto = (p: Product): Product => (overrides.photos[p.id] ? { ...p, photoV: overrides.photos[p.id] } : p);
  const base = defaultProducts.map((p) => withPhoto(finalizeWeighted(applyEdits(p, overrides))));
  const custom = overrides.custom.map((p) => withPhoto(finalizeWeighted(overrides.prices[p.id] !== undefined ? { ...p, price: overrides.prices[p.id] } : p)));
  return sortByCategory([...base, ...custom]);
}

/** Zapne / vypne „dočasně nelze objednat“ u výchozího produktu (vypnuto = nic se neukládá). */
export function setOrderDisabledEdit(overrides: CatalogOverrides, base: Product, disabled: boolean): void {
  const edit: ProductEdit = { ...overrides.edits[base.id] };
  if (disabled) edit.orderDisabled = true;
  else delete edit.orderDisabled;
  if (Object.keys(edit).length) overrides.edits[base.id] = edit;
  else delete overrides.edits[base.id];
}

/** Nastaví dny a časy vyzvednutí výchozího produktu v override záznamu (prázdné = bez omezení, nic se neukládá). */
export function setPickupDaysEdit(overrides: CatalogOverrides, base: Product, days: readonly number[], hours: readonly PickupHours[] = []): void {
  const list = parsePickupDays([...days]);
  const hourList = parsePickupHours([...hours]);
  const edit: ProductEdit = { ...overrides.edits[base.id] };
  if (list.length) edit.pickupDays = list;
  else delete edit.pickupDays;
  if (hourList.length) edit.pickupHours = hourList;
  else delete edit.pickupHours;
  if (Object.keys(edit).length) overrides.edits[base.id] = edit;
  else delete overrides.edits[base.id];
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
