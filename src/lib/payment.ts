import { paymentConfig } from '../config/site';

/** full = celá částka předem převodem/QR; deposit = záloha předem přes QR, doplatek při vyzvednutí. */
export type PaymentMethod = 'full' | 'deposit';

export const PAYMENT_METHODS: readonly PaymentMethod[] = ['full', 'deposit'];

export const isPaymentMethod = (v: unknown): v is PaymentMethod => v === 'full' || v === 'deposit';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Platbu při vyzvednutí (se zálohou) lze zvolit jen u objednávek nad výši zálohy. */
export const depositAvailable = (total: number): boolean => total > paymentConfig.depositAmount;

/**
 * Rozdělení platby – jediné místo, které se používá v košíku i na serveru.
 * amountToPayNow = částka v QR kódu (total pro full, min(total, záloha) pro deposit).
 */
export function paymentSplit(total: number, method: PaymentMethod) {
  const amountToPayNow = method === 'deposit' ? Math.min(round2(total), paymentConfig.depositAmount) : round2(total);
  return { amountToPayNow, remainingOnPickup: round2(total - amountToPayNow) };
}
