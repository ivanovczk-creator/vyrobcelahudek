/**
 * Zvláštní dny provozu (svátky, dovolená, zkrácené vyzvednutí) – obsluha si je nastavuje sama v administraci
 * dopředu, případně s opakováním každý rok. Společné pro košík (prohlížeč), serverovou validaci i administraci.
 *
 * - `closed` – v tyto dny se nevyzvedává (dovolená, svátek).
 * - `hours`  – vyzvednutí jen v rozmezí `open`–`close`; běžná okna z `orderConfig.pickupSchedule` se jím jen ořezávají.
 *
 * Tento soubor nesmí importovat `dates.ts` (ten importuje jeho), proto má vlastní drobné pomocné funkce.
 */
export type SpecialKind = 'closed' | 'hours';

export interface SpecialDay {
  /** První den 'YYYY-MM-DD'. */
  from: string;
  /** Poslední den včetně ('YYYY-MM-DD'); u jednoho dne shodný s `from`. */
  to: string;
  kind: SpecialKind;
  /** Jen u `hours`: 'HH:MM'. */
  open?: string;
  close?: string;
  /** Krátký popis pro zákazníky, např. „Vánoce“. */
  note?: string;
  /** Opakovat každý rok (porovnává se jen měsíc a den). */
  yearly?: boolean;
}

export const MAX_SPECIAL_DAYS = 500;
export const MAX_NOTE = 60;

const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIso(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const dayNumber = (iso: string) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000);

/** Zahodí neplatné záznamy (poškozená data, starý formát `{ date, from, to }` se převede); řazeno podle začátku. */
export function parseSpecialDays(raw: unknown): SpecialDay[] {
  if (!Array.isArray(raw)) return [];
  const out: SpecialDay[] = [];
  for (const item of raw.slice(0, MAX_SPECIAL_DAYS)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;

    // Starý formát (jen zkrácené vyzvednutí jednoho dne): { date, from: 'HH:MM', to: 'HH:MM' }
    if (typeof r.date === 'string' && typeof r.kind === 'undefined') {
      if (isIso(r.date) && typeof r.from === 'string' && typeof r.to === 'string' && CLOCK_RE.test(r.from) && CLOCK_RE.test(r.to) && toMinutes(r.from) < toMinutes(r.to)) {
        out.push({ from: r.date, to: r.date, kind: 'hours', open: r.from, close: r.to });
      }
      continue;
    }

    if (!isIso(r.from) || !isIso(r.to) || r.from > r.to) continue;
    if (dayNumber(r.to) - dayNumber(r.from) > 366) continue;
    const kind = r.kind === 'closed' || r.kind === 'hours' ? r.kind : null;
    if (!kind) continue;
    const day: SpecialDay = { from: r.from, to: r.to, kind };
    if (kind === 'hours') {
      if (typeof r.open !== 'string' || typeof r.close !== 'string' || !CLOCK_RE.test(r.open) || !CLOCK_RE.test(r.close) || toMinutes(r.open) >= toMinutes(r.close)) continue;
      day.open = r.open;
      day.close = r.close;
    }
    const note = typeof r.note === 'string' ? r.note.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE) : '';
    if (note) day.note = note;
    if (r.yearly === true) day.yearly = true;
    out.push(day);
  }
  return out.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

/** Spadá den `date` do pravidla? U ročního opakování se porovnává jen měsíc a den (i přes přelom roku). */
export function ruleCovers(rule: SpecialDay, date: string): boolean {
  if (!rule.yearly) return rule.from <= date && date <= rule.to;
  const md = date.slice(5);
  const f = rule.from.slice(5);
  const t = rule.to.slice(5);
  return f <= t ? f <= md && md <= t : md >= f || md <= t;
}

export interface DayRules {
  closed: boolean;
  /** Průnik všech oken `hours`, která se na den vztahují. */
  window?: { from: string; to: string };
  /** Popisy pravidel pro hlášky zákazníkovi. */
  notes: string[];
  /** Pravidlo „zavřeno“ (první), pro text hlášky. */
  closedNote?: string;
}

/** Co platí v daný den: zavřeno má přednost, okna se protínají. */
export function resolveDay(date: string, rules: readonly SpecialDay[]): DayRules {
  const out: DayRules = { closed: false, notes: [] };
  for (const rule of rules) {
    if (!ruleCovers(rule, date)) continue;
    if (rule.note && !out.notes.includes(rule.note)) out.notes.push(rule.note);
    if (rule.kind === 'closed') {
      if (!out.closed) out.closedNote = rule.note;
      out.closed = true;
    } else if (rule.open && rule.close) {
      const w = out.window;
      out.window = w ? { from: rule.open > w.from ? rule.open : w.from, to: rule.close < w.to ? rule.close : w.to } : { from: rule.open, to: rule.close };
    }
  }
  return out;
}

/** Okno pro `pickupTimesForProducts` (nebo `undefined`, když se den nezkracuje). */
export const windowFor = (date: string, rules: readonly SpecialDay[]): { from: string; to: string } | undefined => resolveDay(date, rules).window;

const trimZero = (t: string) => t.replace(/^0/, '');
/** „8:00–10:00“ */
export const hoursText = (w: { from: string; to: string }): string => `${trimZero(w.from)}–${trimZero(w.to)}`;

/** „31. 12.“, „24.–26. 12.“, „29. 12.–2. 1.“ (bez roku – pro krátké hlášky). */
export function rangeShort(from: string, to: string): string {
  const [, fm, fd] = from.split('-').map(Number);
  const [, tm, td] = to.split('-').map(Number);
  if (from === to) return `${fd}. ${fm}.`;
  return fm === tm ? `${fd}.–${td}. ${fm}.` : `${fd}. ${fm}.–${td}. ${tm}.`;
}

/** Hláška při výběru zavřeného dne. */
export const closedMessage = (note?: string): string =>
  `V tento den nevyzvedáváme${note ? ` (${note})` : ''}. Zvolte prosím jiný den.`;

/** Konkrétní výskyty pravidel (roční se rozvinou) v intervalu `min`–`max`, řazeno podle začátku. */
export function occurrences(rules: readonly SpecialDay[], min: string, max: string): SpecialDay[] {
  const out: SpecialDay[] = [];
  const seen = new Set<string>();
  const push = (r: SpecialDay, from: string, to: string) => {
    if (to < min || from > max) return;
    const key = `${from}|${to}|${r.kind}|${r.open ?? ''}|${r.close ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...r, from, to });
  };
  const y0 = +min.slice(0, 4);
  const y1 = +max.slice(0, 4);
  for (const r of rules) {
    if (!r.yearly) {
      push(r, r.from, r.to);
      continue;
    }
    const f = r.from.slice(5);
    const t = r.to.slice(5);
    for (let y = y0 - 1; y <= y1; y++) {
      const wraps = f > t;
      const from = `${y}-${f}`;
      const to = `${wraps ? y + 1 : y}-${t}`;
      if (isIso(from) && isIso(to)) push(r, from, to);
    }
  }
  return out.sort((a, b) => a.from.localeCompare(b.from));
}

/** Krátký popis pravidla: „zavřeno (Vánoce)“ / „vyzvednutí jen 8:00–10:00 (Silvestr)“. */
export const describeRule = (r: SpecialDay): string =>
  `${r.kind === 'closed' ? 'zavřeno' : `vyzvednutí jen ${hoursText({ from: r.open!, to: r.close! })}`}${r.note ? ` (${r.note})` : ''}`;

/** Velikonoční neděle (Anonymní gregoriánský algoritmus). */
function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const addDays = (iso: string, days: number) => new Date((dayNumber(iso) + days) * 86_400_000).toISOString().slice(0, 10);

/** České státní svátky (dny pracovního klidu) v daném roce. */
/** movable = datum se každý rok mění (Velikonoce), takže se nedá nastavit jako roční opakování. */
export function czechHolidays(year: number): { date: string; name: string; movable: boolean }[] {
  const easter = easterSunday(year);
  const fixed: [string, string][] = [
    ['01-01', 'Nový rok'],
    ['05-01', 'Svátek práce'],
    ['05-08', 'Den vítězství'],
    ['07-05', 'Cyril a Metoděj'],
    ['07-06', 'Jan Hus'],
    ['09-28', 'Den české státnosti'],
    ['10-28', 'Vznik Československa'],
    ['11-17', 'Den boje za svobodu'],
    ['12-24', 'Štědrý den'],
    ['12-25', '1. svátek vánoční'],
    ['12-26', '2. svátek vánoční'],
  ];
  return [
    ...fixed.map(([md, name]) => ({ date: `${year}-${md}`, name, movable: false })),
    { date: addDays(easter, -2), name: 'Velký pátek', movable: true },
    { date: addDays(easter, 1), name: 'Velikonoční pondělí', movable: true },
  ].sort((a, b) => a.date.localeCompare(b.date));
}
