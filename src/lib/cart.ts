import { productById, type Product } from '../data/products';

const STORAGE_KEY = 'lahudky-cart-v1';
export const CART_EVENT = 'cart:change';
/** Vyvolá se, když v košíku přibyde kus (pro animaci lišty). */
export const CART_ADDED_EVENT = 'cart:added';

/** Do localStorage ukládáme jen `id -> množství`; ceny se vždy berou z products.ts. */
type RawCart = Record<string, number>;

export interface CartLine {
  product: Product;
  qty: number;
  total: number;
}

export interface CartSummary {
  lines: CartLine[];
  count: number;
  total: number;
}

function read(): RawCart {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: RawCart = {};
    for (const [id, qty] of Object.entries(parsed)) {
      if (productById.has(id) && Number.isInteger(qty) && (qty as number) > 0) {
        clean[id] = Math.min(qty as number, 99);
      }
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

export function getQty(id: string): number {
  return read()[id] ?? 0;
}

export function setQty(id: string, qty: number) {
  if (!productById.has(id)) return;
  const cart = read();
  const prev = cart[id] ?? 0;
  const next = Math.max(0, Math.min(99, Math.floor(qty)));
  if (next === 0) delete cart[id];
  else cart[id] = next;
  write(cart);
  if (next > prev) window.dispatchEvent(new CustomEvent(CART_ADDED_EVENT));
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
    const product = productById.get(id);
    if (product) lines.push({ product, qty, total: product.price * qty });
  }
  return {
    lines,
    count: lines.reduce((sum, l) => sum + l.qty, 0),
    total: lines.reduce((sum, l) => sum + l.total, 0),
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
