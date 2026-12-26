import { orderConfig } from '../config/site';
import { MIN_LEAD_DAYS } from './leadtime';
import { daysPhrase, pickupTimesFor } from './pickup';
import { closedMessage, resolveDay, type SpecialDay } from './special-days';

/** Pomocné funkce pro práci s daty ve formátu 'YYYY-MM-DD' (bez časových pásem). */

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Dnešní datum v časovém pásmu provozovny (Europe/Prague). */
export function todayISO(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: orderConfig.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isValidISO(value: string): boolean {
  if (!ISO_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 0 = neděle ... 6 = sobota */
export function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatDateCz(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('cs-CZ', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** `leadDays` = minimální předstih pro daný košík (viz leadDaysFor); bez udání nejkratší možný. */
export function pickupBounds(now = new Date(), leadDays: number = MIN_LEAD_DAYS) {
  const today = todayISO(now);
  return {
    min: addDaysISO(today, leadDays),
    max: addDaysISO(today, orderConfig.maxAheadDays),
  };
}

/** Vrací text chyby (česky), nebo prázdný řetězec, pokud je datum v pořádku. */
export const BLOCKED_DATE_MESSAGE = 'Tento termín je již plně obsazen. Zvolte prosím jiný.';

export function pickupDateProblem(
  value: string,
  now = new Date(),
  blockedDates: readonly string[] = [],
  leadDays: number = MIN_LEAD_DAYS,
  /** Dny v týdnu, kdy lze celý košík vyzvednout (viz allowedWeekdays); bez udání se kontroluje jen otevírací doba. */
  allowedDays?: readonly number[],
  /** Svátky, dovolená a zkrácený provoz nastavené obsluhou (viz special-days.ts). */
  specialDays: readonly SpecialDay[] = [],
): string {
  if (!value) return 'Vyberte datum vyzvednutí.';
  if (!isValidISO(value)) return 'Zadejte platné datum.';
  const { min, max } = pickupBounds(now, leadDays);
  if (value < min) return `Nejdříve lze vyzvednout ${formatDateCz(min)}.`;
  if (value > max) return 'Takto daleko dopředu zatím objednávky nepřijímáme.';
  if (orderConfig.blockedDates.includes(value) || blockedDates.includes(value)) return BLOCKED_DATE_MESSAGE;
  const special = resolveDay(value, specialDays);
  if (special.closed) return closedMessage(special.closedNote);
  const weekday = weekdayOf(value);
  if (pickupTimesFor(weekday).length === 0) return 'V tento den je zavřeno a objednávky se nevyzvedávají. Zvolte prosím jiný den.';
  if (allowedDays) {
    if (allowedDays.length === 0) return 'Zboží v košíku nelze vyzvednout ve stejný den. Rozdělte prosím objednávku.';
    if (!allowedDays.includes(weekday)) return `Zboží v košíku lze vyzvednout jen ${daysPhrase(allowedDays)}.`;
  }
  return '';
}
