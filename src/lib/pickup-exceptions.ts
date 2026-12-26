import { isValidISO } from './dates';

/**
 * Zkrácené vyzvednutí v konkrétní den (např. Silvestr jen 8:00–10:00).
 * Oknem se jen omezují běžná okna z `orderConfig.pickupSchedule` (nikdy se nerozšiřují).
 * Společné pro košík (prohlížeč), serverovou validaci i administraci.
 */
export interface PickupException {
  /** 'YYYY-MM-DD' */
  date: string;
  /** 'HH:MM' */
  from: string;
  /** 'HH:MM' */
  to: string;
}

const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Neplatné záznamy zahodí; pro jedno datum platí poslední; výsledek řazen podle data. */
export function parsePickupExceptions(raw: unknown): PickupException[] {
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<string, PickupException>();
  for (const item of raw) {
    const { date, from, to } = (item ?? {}) as Record<string, unknown>;
    if (typeof date !== 'string' || typeof from !== 'string' || typeof to !== 'string') continue;
    if (!isValidISO(date) || !CLOCK_RE.test(from) || !CLOCK_RE.test(to) || toMinutes(from) >= toMinutes(to)) continue;
    byDate.set(date, { date, from, to });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Spojí více seznamů (např. pevná konfigurace + administrace); pro stejné datum platí průnik oken. */
export function mergePickupExceptions(...lists: readonly (readonly PickupException[])[]): PickupException[] {
  const byDate = new Map<string, PickupException>();
  for (const e of lists.flat()) {
    const prev = byDate.get(e.date);
    byDate.set(e.date, prev ? { date: e.date, from: e.from > prev.from ? e.from : prev.from, to: e.to < prev.to ? e.to : prev.to } : e);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Okno platné pro dané datum (nebo `undefined` = běžná otevírací doba). */
export const exceptionFor = (date: string, list: readonly PickupException[]): { from: string; to: string } | undefined => {
  const e = list.find((x) => x.date === date);
  return e ? { from: e.from, to: e.to } : undefined;
};

const trimZero = (t: string) => t.replace(/^0/, '');
/** „8:00–10:00“ */
export const exceptionText = (e: { from: string; to: string }): string => `${trimZero(e.from)}–${trimZero(e.to)}`;
