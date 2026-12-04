import { orderConfig } from '../config/site';
import { mainOfProduct, type Product } from '../data/products';

/**
 * Minimální předstih objednávky podle hlavní kategorie (orderConfig.leadDays).
 * Společné pro košík (prohlížeč) i serverovou validaci /api/order.
 */
const values = Object.values(orderConfig.leadDays);

/** Nejkratší předstih v nabídce (studená kuchyně) – platí, dokud není v košíku nic jiného. */
export const MIN_LEAD_DAYS = Math.min(...values);
/** Nejdelší předstih v nabídce (cukrárna, pekárna). */
export const MAX_LEAD_DAYS = Math.max(...values);

/** Předstih (ve dnech) pro daný košík = maximum ze všech položek; prázdný košík má nejkratší předstih. */
export function leadDaysFor(items: readonly Pick<Product, 'category'>[]): number {
  if (items.length === 0) return MIN_LEAD_DAYS;
  return Math.max(...items.map((p) => orderConfig.leadDays[mainOfProduct(p)] ?? MAX_LEAD_DAYS));
}

/** „1 den“ / „2 dny“ / „5 dní“. */
export const daysLabel = (n: number) => `${n} ${n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní'}`;
