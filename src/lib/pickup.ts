import { orderConfig } from '../config/site';
import type { Product } from '../data/products';

/**
 * Dny a časy vyzvednutí – společné pro košík (prohlížeč), serverovou validaci a JSON-LD.
 * Dny v týdnu: 0 = neděle ... 6 = sobota (jako `Date.getUTCDay`).
 */

/** Okna vyzvednutí v daný den v týdnu (prázdné = zavřeno). */
export const pickupTimesFor = (weekday: number): readonly string[] => orderConfig.pickupSchedule[weekday] ?? [];

/** Dny v týdnu, kdy se vyzvedává (podle `orderConfig.pickupSchedule`). */
export const openWeekdays = (): number[] => [0, 1, 2, 3, 4, 5, 6].filter((d) => pickupTimesFor(d).length > 0);

/** Pořadí dnů pro zobrazení: pondělí → neděle. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const WEEKDAY_SHORT = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'] as const;
export const WEEKDAY_NAME = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'] as const;
const WEEKDAY_IN = ['v neděli', 'v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu'] as const;

/** „v úterý, ve čtvrtek a v sobotu“ */
export function daysPhrase(days: readonly number[]): string {
  const list = WEEK_ORDER.filter((d) => days.includes(d)).map((d) => WEEKDAY_IN[d]);
  return list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} a ${list[list.length - 1]}`;
}

/** „Út, Čt, So“ (krátký zápis na kartě produktu) */
export const daysShort = (days: readonly number[]): string => WEEK_ORDER.filter((d) => days.includes(d)).map((d) => WEEKDAY_SHORT[d]).join(', ');

/** Omezení dnů vyzvednutí u produktu (prázdné / chybějící = bez omezení). */
export const restrictedDays = (p: Pick<Product, 'pickupDays'>): number[] => p.pickupDays ?? [];

/**
 * Dny, kdy lze vyzvednout celý košík: dny s otevřeno ∩ omezení všech produktů.
 * Prázdný výsledek = produkty v košíku nelze vyzvednout ve stejný den.
 */
export function allowedWeekdays(items: readonly Pick<Product, 'pickupDays'>[]): number[] {
  return items.reduce((days, p) => (p.pickupDays?.length ? days.filter((d) => p.pickupDays!.includes(d)) : days), openWeekdays());
}

/** Zkrácené hodiny dne, např. „6:00–17:00“ (od začátku prvního do konce posledního okna). */
export function openingHoursOf(weekday: number): { opens: string; closes: string } | null {
  const times = pickupTimesFor(weekday);
  if (!times.length) return null;
  const [opens] = times[0].split(/\s*[–-]\s*/);
  const closes = times[times.length - 1].split(/\s*[–-]\s*/)[1];
  return { opens, closes };
}

const SCHEMA_DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** Otevírací doba pro schema.org (OpeningHoursSpecification): dny se stejnou dobou jsou spojené. */
export function openingHoursSpecification() {
  const groups: { days: number[]; opens: string; closes: string }[] = [];
  for (const d of WEEK_ORDER) {
    const h = openingHoursOf(d);
    if (!h) continue;
    const g = groups.find((x) => x.opens === h.opens && x.closes === h.closes);
    if (g) g.days.push(d);
    else groups.push({ days: [d], ...h });
  }
  return groups.map((g) => ({
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: g.days.map((d) => `https://schema.org/${SCHEMA_DAY[d]}`),
    opens: g.opens,
    closes: g.closes,
  }));
}

const trimZero = (t: string) => t.replace(/^0/, '');

/** Řádky pro zobrazení: „Po–Pá 6:00–17:00“, „So 7:00–11:00“, „Ne zavřeno“ (po sobě jdoucí dny se stejnou dobou se spojí). */
export function openingHoursLines(): string[] {
  const groups: { days: number[]; text: string }[] = [];
  for (const d of WEEK_ORDER) {
    const h = openingHoursOf(d);
    const text = h ? `${trimZero(h.opens)}–${trimZero(h.closes)}` : 'zavřeno';
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.days.push(d);
    else groups.push({ days: [d], text });
  }
  return groups.map((g) => {
    const first = WEEKDAY_SHORT[g.days[0]];
    const last = WEEKDAY_SHORT[g.days[g.days.length - 1]];
    return `${g.days.length > 1 ? `${first}–${last}` : first} ${g.text}`;
  });
}
