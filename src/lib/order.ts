import { orderConfig, paymentConfig } from '../config/site';
import type { Product } from '../data/products';
import { pickupDateProblem, todayISO } from './dates';
import { leadDaysFor } from './leadtime';
import { depositAvailable, isPaymentMethod, paymentSplit, type PaymentMethod } from './payment';
import { buildSpayd, generateVariableSymbol } from './spayd';

/** Co posílá prohlížeč na /api/order. */
export interface OrderRequest {
  items: { id: string; qty: number }[];
  name: string;
  phone: string;
  email: string;
  note: string;
  date: string; // YYYY-MM-DD
  time: string;
  consent: boolean;
  /** Způsob platby: celá částka předem, nebo záloha předem + doplatek při vyzvednutí. */
  paymentMethod: PaymentMethod;
  /** Honeypot – musí zůstat prázdný. */
  website?: string;
}

export interface OrderLine {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

/** Co vrací /api/order (a co se zobrazí v potvrzení). */
export interface OrderResult {
  vs: string;
  total: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  date: string;
  time: string;
  lines: OrderLine[];
  paymentMethod: PaymentMethod;
  /** Částka k úhradě předem – přesně ta, na kterou je vystaven QR kód. */
  amountToPayNow: number;
  /** Doplatek při převzetí (0 u platby předem). */
  remainingOnPickup: number;
  /** Řetězec SPAYD pro QR kód (částka = amountToPayNow). */
  spayd: string;
}

export type ValidationResult =
  | { ok: true; data: OrderRequest }
  | { ok: false; errors: Record<string, string> };

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** lockedDates = termíny zablokované v administraci (načtené na serveru z úložiště). */
export function validateOrder(
  raw: unknown,
  catalog: ReadonlyMap<string, Product>,
  blockedDates: readonly string[] = [],
): ValidationResult {
  const errors: Record<string, string> = {};
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  // Položky
  const items: OrderRequest['items'] = [];
  if (!Array.isArray(r.items) || r.items.length === 0) {
    errors.items = 'Košík je prázdný.';
  } else if (r.items.length > 100) {
    errors.items = 'Příliš mnoho položek.';
  } else {
    const seen = new Set<string>();
    for (const it of r.items) {
      const id = str((it as any)?.id, 100);
      const qty = (it as any)?.qty;
      if (!catalog.has(id) || seen.has(id) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        errors.items = 'Košík obsahuje neplatnou položku.';
        break;
      }
      seen.add(id);
      items.push({ id, qty });
    }
  }

  const name = str(r.name, 100);
  if (name.length < 3 || !name.includes(' ')) errors.name = 'Zadejte jméno a příjmení.';

  const phone = str(r.phone, 30);
  const phoneDigits = phone.replace(/\D/g, '');
  if (!/^[+\d][\d\s()-]*$/.test(phone) || phoneDigits.length < 9 || phoneDigits.length > 15) {
    errors.phone = 'Zadejte platné telefonní číslo.';
  }

  const email = str(r.email, 150);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Zadejte platný e-mail.';

  const note = str(r.note, 1000);

  const date = str(r.date, 10);
  // Předstih = maximum ze všech položek (studená kuchyně +1 den, cukrárna/pekárna +2 dny).
  const leadDays = leadDaysFor(items.map((i) => catalog.get(i.id)!));
  const dateProblem = pickupDateProblem(date, new Date(), blockedDates, leadDays);
  if (dateProblem) errors.date = dateProblem;

  const time = str(r.time, 40);
  if (!orderConfig.pickupTimes.includes(time)) errors.time = 'Vyberte čas vyzvednutí.';

  if (r.consent !== true) errors.consent = 'Pro odeslání je nutný souhlas s podmínkami.';

  // Způsob platby (bez udání = celá částka předem). Záloha má smysl jen u objednávek nad její výši –
  // celková částka se počítá ze serverového katalogu, ne z hodnot z prohlížeče.
  const paymentMethod: PaymentMethod = r.paymentMethod === undefined ? 'full' : (r.paymentMethod as PaymentMethod);
  if (!isPaymentMethod(paymentMethod)) {
    errors.paymentMethod = 'Vyberte způsob platby.';
  } else if (paymentMethod === 'deposit' && !errors.items) {
    const total = Math.round(items.reduce((s, i) => s + catalog.get(i.id)!.price * i.qty, 0) * 100) / 100;
    if (!depositAvailable(total)) {
      errors.paymentMethod = `Platba při vyzvednutí je dostupná jen u objednávek nad ${paymentConfig.depositAmount} Kč.`;
    }
  }

  if (str(r.website, 200)) errors.website = 'Odeslání odmítnuto.';

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { items, name, phone, email, note, date, time, consent: true, paymentMethod } };
}

/**
 * Přepočítá ceny ze serverového katalogu (výchozí produkty + úpravy z administrace; ceně z prohlížeče se nevěří),
 * a vygeneruje VS + SPAYD. Obalový materiál se neúčtuje – naúčtuje se při převzetí.
 */
export function buildOrder(data: OrderRequest, catalog: ReadonlyMap<string, Product>): OrderResult {
  const lines: OrderLine[] = data.items.map(({ id, qty }) => {
    const p = catalog.get(id)!;
    return {
      id: p.id,
      name: p.name,
      qty,
      unitPrice: p.price,
      lineTotal: Math.round(p.price * qty * 100) / 100,
    };
  });

  const total = Math.round(lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
  const vs = generateVariableSymbol(todayISO());

  // QR kód vždy přesně na částku k úhradě předem (celá objednávka, nebo záloha), stejný VS u obou variant.
  const { amountToPayNow, remainingOnPickup } = paymentSplit(total, data.paymentMethod);
  const spayd = buildSpayd({
    iban: paymentConfig.iban,
    amount: amountToPayNow,
    currency: paymentConfig.currency,
    variableSymbol: vs,
    message: `${data.paymentMethod === 'deposit' ? 'Zaloha ' : ''}${paymentConfig.message} ${vs}`,
    recipientName: paymentConfig.recipientName,
  });

  return {
    vs,
    total,
    paymentMethod: data.paymentMethod,
    amountToPayNow,
    remainingOnPickup,
    name: data.name,
    email: data.email,
    phone: data.phone,
    note: data.note,
    date: data.date,
    time: data.time,
    lines,
    spayd,
  };
}
