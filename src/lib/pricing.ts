import { mainOfProduct, type Product } from '../data/products';

/**
 * Automatická krabice ke studené kuchyni – společná logika pro košík (prohlížeč)
 * i serverový výpočet objednávky (/api/order), aby se částky vždy shodovaly.
 */
export const BOX_ID = 'krabice';
export const BOX_NAME = 'Krabice';
export const BOX_PRICE = 30;
/** Kolik kusů studené kuchyně se vejde do jedné krabice. */
export const BOX_CAPACITY = 15;
export const BOX_EXPLANATION = `1 krabice na každých ${BOX_CAPACITY} ks studené kuchyně`;

export interface BoxLine {
  id: typeof BOX_ID;
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  /** Kolik kusů studené kuchyně se do krabic počítá. */
  coldCount: number;
}

/** Celkový počet kusů z hlavní kategorie Studená kuchyně. */
export function coldKitchenCount(lines: readonly { product: Pick<Product, 'category'>; qty: number }[]): number {
  return lines.reduce((sum, l) => sum + (mainOfProduct(l.product) === 'studena-kuchyne' ? l.qty : 0), 0);
}

/** Počet krabic: ceil(kusy / 15) – tedy 1–15 ks = 1, 16–30 ks = 2 atd.; bez studené kuchyně žádná. */
export const boxQuantity = (coldCount: number) => (coldCount > 0 ? Math.ceil(coldCount / BOX_CAPACITY) : 0);

/** Položka „Krabice“ pro daný košík, nebo `null`, pokud v něm není studená kuchyně. */
export function boxLineFor(lines: readonly { product: Pick<Product, 'category'>; qty: number }[]): BoxLine | null {
  const coldCount = coldKitchenCount(lines);
  const qty = boxQuantity(coldCount);
  if (qty === 0) return null;
  return { id: BOX_ID, name: BOX_NAME, qty, unitPrice: BOX_PRICE, lineTotal: qty * BOX_PRICE, coldCount };
}
