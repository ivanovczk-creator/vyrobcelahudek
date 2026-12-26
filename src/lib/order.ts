import type { Product } from '../data/products';
import { pickupDateProblem, todayISO, weekdayOf } from './dates';
import { leadDaysFor } from './leadtime';
import { allowedWeekdays, pickupTimesForProducts } from './pickup';
import { exceptionFor, type PickupException } from './pickup-exceptions';
import { cartKey, resolveLine } from './weighted';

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
  /** `weightGrams` = přesná gramáž u produktů prodávaných na váhu (chybí = výchozí krabička); qty = počet takových porcí. */
  items: { id: string; weightGrams?: number; qty: number }[];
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
  /** Přesná gramáž jedné porce u produktů prodávaných na váhu. */
  weightGrams?: number;
  /** Aktuální název produktu v době objednávky (včetně úprav z administrace). */
  name: string;
  /** Aktuální váha / gramáž (u vážených produktů zvolená gramáž, např. „340 g“); pokud je zadaná. */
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
  /** Zkrácené vyzvednutí v konkrétní den (viz pickup-exceptions.ts). */
  pickupExceptions: readonly PickupException[] = [],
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
      const weightGrams = (it as any)?.weightGrams;
      const qty = (it as any)?.qty;
      const product = catalog.get(id);
      if (product?.orderDisabled) {
        errors.items = `Produkt „${product.name}“ si teď nelze objednat přes e-shop. Odeberte ho prosím z košíku.`;
        break;
      }
      // Gramáž musí být celé číslo od minima produktu; u běžných produktů se nesmí posílat vůbec.
      const grams = weightGrams === undefined || weightGrams === null ? null : weightGrams;
      const line = product ? resolveLine(product, grams) : null;
      // Každá gramáž téhož produktu je samostatná položka (jen jednou).
      const key = product ? cartKey(product, grams) : id;
      if (!product || !line || seen.has(key) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        errors.items = 'Košík obsahuje neplatnou položku.';
        break;
      }
      seen.add(key);
      items.push(line.grams ? { id, weightGrams: line.grams, qty } : { id, qty });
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
  // Některé produkty (např. zákusky) lze vyzvednout jen v určité dny v týdnu – platí průnik pro celý košík.
  const products = items.map((i) => catalog.get(i.id)!);
  const allowed = allowedWeekdays(products);
  const dateProblem = pickupDateProblem(date, new Date(), blockedDates, leadDays, allowed);
  if (dateProblem) errors.date = dateProblem;

  const time = str(r.time, 40);
  // Okna vyzvednutí se liší podle dne v týdnu (viz orderConfig.pickupSchedule).
  if (!time || (!dateProblem && !pickupTimesForProducts(weekdayOf(date), products, exceptionFor(date, pickupExceptions)).includes(time))) errors.time = 'Vyberte čas vyzvednutí.';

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
  const lines: OrderLine[] = data.items.map(({ id, weightGrams, qty }) => {
    const p = catalog.get(id)!;
    // Cena i označení gramáže se vždy přepočítají z katalogu na serveru (u vážených podle zvolené gramáže).
    const line = resolveLine(p, weightGrams ?? null)!;
    return {
      id: p.id,
      ...(line.grams ? { weightGrams: line.grams } : {}),
      name: p.name,
      ...(line.label ? { weight: line.label } : {}),
      qty,
      unitPrice: line.unitPrice,
      lineTotal: Math.round(line.unitPrice * qty * 100) / 100,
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
