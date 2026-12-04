import { orderConfig, paymentConfig } from '../config/site';
import type { Product } from '../data/products';
import { pickupDateProblem, todayISO } from './dates';
import { boxLineFor } from './pricing';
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
  /** Řetězec SPAYD pro QR kód. */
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
  const dateProblem = pickupDateProblem(date, new Date(), blockedDates);
  if (dateProblem) errors.date = dateProblem;

  const time = str(r.time, 40);
  if (!orderConfig.pickupTimes.includes(time)) errors.time = 'Vyberte čas vyzvednutí.';

  if (r.consent !== true) errors.consent = 'Pro odeslání je nutný souhlas s podmínkami.';

  if (str(r.website, 200)) errors.website = 'Odeslání odmítnuto.';

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { items, name, phone, email, note, date, time, consent: true } };
}

/**
 * Přepočítá ceny ze serverového katalogu (výchozí produkty + úpravy z administrace; ceně z prohlížeče se nevěří),
 * přidá automatickou krabici ke studené kuchyni a vygeneruje VS + SPAYD.
 */
export function buildOrder(data: OrderRequest, catalog: ReadonlyMap<string, Product>): OrderResult {
  const products = data.items.map(({ id, qty }) => ({ product: catalog.get(id)!, qty }));
  const lines: OrderLine[] = products.map(({ product: p, qty }) => ({
    id: p.id,
    name: p.name,
    qty,
    unitPrice: p.price,
    lineTotal: Math.round(p.price * qty * 100) / 100,
  }));

  const box = boxLineFor(products);
  if (box) lines.push({ id: box.id, name: box.name, qty: box.qty, unitPrice: box.unitPrice, lineTotal: box.lineTotal });

  const total = Math.round(lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
  const vs = generateVariableSymbol(todayISO());

  const spayd = buildSpayd({
    iban: paymentConfig.iban,
    amount: total,
    currency: paymentConfig.currency,
    variableSymbol: vs,
    message: `${paymentConfig.message} ${vs}`,
    recipientName: paymentConfig.recipientName,
  });

  return {
    vs,
    total,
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
