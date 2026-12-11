import { orderConfig } from '../config/site';
import type { Product } from '../data/products';
import { pickupDateProblem, todayISO } from './dates';
import { leadDaysFor } from './leadtime';
import { findPack, lineKey } from './variants';

/**
 * Číslo objednávky: RRMMDD + 4 náhodné číslice (10 číslic).
 * @param isoDate datum objednávky ve formátu YYYY-MM-DD
 */
export function generateOrderNumber(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  const rand = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
  return `${y.slice(-2)}${m}${d}${rand}`;
}

/** Co posílá prohlížeč na /api/order. */
export interface OrderRequest {
  /** `variant` = id varianty balení (prázdné / chybějící = základní balení). */
  items: { id: string; variant?: string; qty: number }[];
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
  /** Id varianty balení (chybí u základního balení). */
  variantId?: string;
  /** Aktuální název produktu v době objednávky (včetně úprav z administrace). */
  name: string;
  /** Aktuální váha / gramáž (u varianty balení její označení, např. „1 kg“); pokud je zadaná. */
  weight?: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

/** Co vrací /api/order (a co se zobrazí v potvrzení). */
export interface OrderResult {
  /** Číslo objednávky. */
  orderNumber: string;
  total: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  date: string;
  time: string;
  lines: OrderLine[];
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
      const variant = str((it as any)?.variant, 30);
      const qty = (it as any)?.qty;
      const product = catalog.get(id);
      const key = lineKey(id, variant);
      // Každá kombinace produkt + varianta balení je samostatná položka (jen jednou).
      if (!product || !findPack(product, variant) || seen.has(key) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        errors.items = 'Košík obsahuje neplatnou položku.';
        break;
      }
      seen.add(key);
      items.push(variant ? { id, variant, qty } : { id, qty });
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

  if (str(r.website, 200)) errors.website = 'Odeslání odmítnuto.';

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { items, name, phone, email, note, date, time, consent: true } };
}

/**
 * Přepočítá ceny ze serverového katalogu (výchozí produkty + úpravy z administrace; ceně z prohlížeče se nevěří),
 * a vygeneruje číslo objednávky. Platí se při převzetí; obalový materiál se naúčtuje také až při převzetí.
 */
export function buildOrder(data: OrderRequest, catalog: ReadonlyMap<string, Product>): OrderResult {
  const lines: OrderLine[] = data.items.map(({ id, variant, qty }) => {
    const p = catalog.get(id)!;
    // Cena i označení balení se berou z katalogu na serveru (u varianty její gramáž a cena).
    const pack = findPack(p, variant ?? '')!;
    const weight = variant ? pack.label : p.weight;
    return {
      id: p.id,
      ...(variant ? { variantId: variant } : {}),
      name: p.name,
      ...(weight ? { weight } : {}),
      qty,
      unitPrice: pack.price,
      lineTotal: Math.round(pack.price * qty * 100) / 100,
    };
  });

  const total = Math.round(lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
  const orderNumber = generateOrderNumber(todayISO());

  return {
    orderNumber,
    total,
    name: data.name,
    email: data.email,
    phone: data.phone,
    note: data.note,
    date: data.date,
    time: data.time,
    lines,
  };
}
