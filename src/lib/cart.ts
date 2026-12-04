import { products as defaultProducts, type Product } from '../data/products';
import { boxLineFor, type BoxLine } from './pricing';

const STORAGE_KEY = 'lahudky-cart-v1';
const CATALOG_KEY = 'lahudky-catalog-v1';
export const CART_EVENT = 'cart:change';
/** Vyvolá se, když v košíku přibyde kus (pro animaci lišty). */
export const CART_ADDED_EVENT = 'cart:added';

/** Do localStorage ukládáme jen `id -> množství`; ceny se vždy berou z katalogu. */
type RawCart = Record<string, number>;

export interface CartLine {
  product: Product;
  qty: number;
  total: number;
}

export interface CartSummary {
  lines: CartLine[];
  /** Automatická krabice ke studené kuchyni (nebo `null`). */
  box: BoxLine | null;
  /** Počet kusů produktů (krabice se nepočítají). */
  count: number;
  /** Celkem včetně krabic. */
  total: number;
}

// ───────────── Katalog (ceny a produkty) ─────────────
// Výchozí katalog je zabudovaný ve stránce; aktuální ceny a produkty přidané v administraci se
// doplní z vloženého JSON na stránce a z /api/catalog (Netlify Blobs).
let catalog = new Map<string, Product>(defaultProducts.map((p) => [p.id, p]));

export const getProduct = (id: string): Product | undefined => catalog.get(id);

/** Doplní/přepíše produkty (např. z dat vložených do stránky serverem). */
export function mergeProducts(items: readonly Product[]) {
  for (const p of items) catalog.set(p.id, p);
}

function applyCatalog(items: readonly Product[]) {
  catalog = new Map(items.map((p) => [p.id, p]));
}

let inflight: Promise<boolean> | null = null;

/** Stáhne aktuální katalog; po změně cen/produktů vyvolá překreslení košíku. Vrací `true` při úspěchu. */
export function refreshCatalog(): Promise<boolean> {
  inflight ??= (async () => {
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store' });
      if (!res.ok) return false;
      const data = (await res.json()) as { products?: Product[] };
      if (!Array.isArray(data.products) || data.products.length === 0) return false;
      applyCatalog(data.products);
      try {
        localStorage.setItem(CATALOG_KEY, JSON.stringify(data.products));
      } catch {
        /* nevadí */
      }
      pruneUnknown();
      window.dispatchEvent(new CustomEvent(CART_EVENT));
      return true;
    } catch {
      return false;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

// ───────────── Košík ─────────────
function read(): RawCart {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: RawCart = {};
    for (const [id, qty] of Object.entries(parsed)) {
      if (Number.isInteger(qty) && (qty as number) > 0) clean[id] = Math.min(qty as number, 99);
    }
    return clean;
  } catch {
    return {};
  }
}

function write(cart: RawCart) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  } catch {
    /* localStorage nedostupné (např. soukromý režim) – košík jen nebude trvalý */
  }
  window.dispatchEvent(new CustomEvent(CART_EVENT));
}

/** Po stažení katalogu zahodí položky, které už neexistují (produkt smazaný v administraci). */
function pruneUnknown() {
  const cart = read();
  const known = Object.fromEntries(Object.entries(cart).filter(([id]) => catalog.has(id)));
  if (Object.keys(known).length !== Object.keys(cart).length) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(known));
    } catch {
      /* nevadí */
    }
  }
}

export function getQty(id: string): number {
  return read()[id] ?? 0;
}

export function setQty(id: string, qty: number) {
  if (!catalog.has(id)) return;
  const cart = read();
  const prev = cart[id] ?? 0;
  const next = Math.max(0, Math.min(99, Math.floor(qty)));
  if (next === 0) delete cart[id];
  else cart[id] = next;
  write(cart);
  if (next > prev) window.dispatchEvent(new CustomEvent(CART_ADDED_EVENT));
  void ensureFresh();
}

export function changeQty(id: string, delta: number) {
  setQty(id, getQty(id) + delta);
}

export function clearCart() {
  write({});
}

export function getSummary(): CartSummary {
  const cart = read();
  const lines: CartLine[] = [];
  for (const [id, qty] of Object.entries(cart)) {
    const product = catalog.get(id);
    if (product) lines.push({ product, qty, total: Math.round(product.price * qty * 100) / 100 });
  }
  const box = boxLineFor(lines);
  const total = lines.reduce((sum, l) => sum + l.total, 0) + (box?.lineTotal ?? 0);
  return {
    lines,
    box,
    count: lines.reduce((sum, l) => sum + l.qty, 0),
    total: Math.round(total * 100) / 100,
  };
}

/** Zavolá `fn` při každé změně košíku (i z jiné záložky). */
export function onCartChange(fn: () => void) {
  window.addEventListener(CART_EVENT, fn);
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY || e.key === null) fn();
  });
  fn();
}

// ───────────── Start (jen v prohlížeči) ─────────────
let freshRequested = false;
/** Aktuální ceny se stáhnou jednou za načtení stránky, a to jen když v košíku něco je. */
function ensureFresh() {
  if (freshRequested || Object.keys(read()).length === 0) return Promise.resolve(false);
  freshRequested = true;
  return refreshCatalog();
}

if (typeof window !== 'undefined') {
  // 1) poslední známý katalog z předchozí návštěvy (aby košík s přidanými produkty nebyl na chvíli prázdný)
  try {
    const cached = JSON.parse(localStorage.getItem(CATALOG_KEY) ?? 'null');
    if (Array.isArray(cached) && cached.length) applyCatalog(cached as Product[]);
  } catch {
    /* nevadí */
  }
  // 2) produkty, které server vložil přímo do stránky (nejčerstvější data pro zobrazený výpis)
  try {
    const embedded = document.getElementById('catalog-data')?.textContent;
    if (embedded) mergeProducts(JSON.parse(embedded) as Product[]);
  } catch {
    /* nevadí */
  }
  // 3) aktuální ceny z úložiště
  void ensureFresh();
}
