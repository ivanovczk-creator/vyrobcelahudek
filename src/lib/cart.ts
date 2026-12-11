import { products as defaultProducts, type Product } from '../data/products';
import { leadDaysFor } from './leadtime';
import { findPack, parseKey } from './variants';

const STORAGE_KEY = 'lahudky-cart-v1';
const CATALOG_KEY = 'lahudky-catalog-v1';
export const CART_EVENT = 'cart:change';
/** Vyvolá se, když v košíku přibyde kus (pro animaci lišty). */
export const CART_ADDED_EVENT = 'cart:added';

/**
 * Do localStorage ukládáme jen `klíč -> množství`; ceny se vždy berou z katalogu.
 * Klíč je id produktu (základní balení) nebo `id@varianta` – každá varianta balení je samostatná položka.
 */
type RawCart = Record<string, number>;

export interface CartLine {
  /** Klíč položky v košíku (`id` nebo `id@varianta`). */
  key: string;
  product: Product;
  /** Id varianty balení; prázdné = základní balení. */
  variantId: string;
  /** Označení balení (gramáž): u varianty její název, jinak váha produktu (může být prázdné). */
  packLabel: string;
  /** Cena za kus zvoleného balení. */
  unitPrice: number;
  qty: number;
  total: number;
}

export interface CartSummary {
  lines: CartLine[];
  /** Počet kusů v košíku. */
  count: number;
  total: number;
  /** Minimální předstih vyzvednutí ve dnech = maximum ze všech položek v košíku. */
  leadDays: number;
}

// ───────────── Katalog (ceny a produkty) ─────────────
// Výchozí katalog je zabudovaný ve stránce; aktuální ceny a produkty přidané v administraci se
// doplní z vloženého JSON na stránce a z /api/catalog (Netlify Blobs).
let catalog = new Map<string, Product>(defaultProducts.map((p) => [p.id, p]));

export const getProduct = (id: string): Product | undefined => catalog.get(id);

/** Produkt a balení, na které klíč košíku odkazuje (nebo `null`, pokud už neexistují). */
function resolve(key: string) {
  const { id, variantId } = parseKey(key);
  const product = catalog.get(id);
  const pack = product ? findPack(product, variantId) : undefined;
  return product && pack ? { product, pack, variantId } : null;
}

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

/** Po stažení katalogu zahodí položky, které už neexistují (produkt nebo varianta smazaná v administraci). */
function pruneUnknown() {
  const cart = read();
  const known = Object.fromEntries(Object.entries(cart).filter(([key]) => resolve(key)));
  if (Object.keys(known).length !== Object.keys(cart).length) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(known));
    } catch {
      /* nevadí */
    }
  }
}

export function getQty(key: string): number {
  return read()[key] ?? 0;
}

/** Počet kusů produktu v košíku napříč všemi variantami balení. */
export function getProductQty(id: string): number {
  return Object.entries(read()).reduce((sum, [key, qty]) => (parseKey(key).id === id ? sum + qty : sum), 0);
}

export function setQty(key: string, qty: number) {
  if (!resolve(key)) return;
  const cart = read();
  const prev = cart[key] ?? 0;
  const next = Math.max(0, Math.min(99, Math.floor(qty)));
  if (next === 0) delete cart[key];
  else cart[key] = next;
  write(cart);
  if (next > prev) window.dispatchEvent(new CustomEvent(CART_ADDED_EVENT));
  void ensureFresh();
}

export function changeQty(key: string, delta: number) {
  setQty(key, getQty(key) + delta);
}

export function clearCart() {
  write({});
}

export function getSummary(): CartSummary {
  const cart = read();
  const lines: CartLine[] = [];
  for (const [key, qty] of Object.entries(cart)) {
    const r = resolve(key);
    if (!r) continue;
    lines.push({
      key,
      product: r.product,
      variantId: r.variantId,
      packLabel: r.variantId ? r.pack.label : (r.product.weight ?? ''),
      unitPrice: r.pack.price,
      qty,
      total: Math.round(r.pack.price * qty * 100) / 100,
    });
  }
  const total = lines.reduce((sum, l) => sum + l.total, 0);
  return {
    lines,
    leadDays: leadDaysFor(lines.map((l) => l.product)),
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
