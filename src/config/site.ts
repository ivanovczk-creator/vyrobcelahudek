import type { MainCategoryId } from '../data/products';

/**
 * Centrální nastavení webu a e-shopu.
 * Vše, co se bude měnit (blokované dny, kontakty), je tady.
 */

/** Veřejná adresa webu (bez lomítka na konci). Použije se pro canonical, OpenGraph a JSON-LD. */
export const SITE_URL = 'https://vyrobcelahudek.cz';

/** Výchozí obrázek pro sdílení (OpenGraph / Twitter), 1200×630. */
export const DEFAULT_OG_IMAGE = '/images/og-default.jpg';

/** Lokální SEO: střed a dosah oblasti, kam doručujeme / odkud k nám jezdí zákazníci. */
export const serviceArea = {
  latitude: 48.983,
  longitude: 16.524,
  radiusMeters: 20000,
  towns: [
    'Pohořelice',
    'Židlochovice',
    'Hrušovany u Brna',
    'Rajhrad',
    'Modřice',
    'Ivančice',
    'Dolní Kounice',
    'Hustopeče',
    'Mikulov',
    'Vranovice',
    'Pasohlávky',
    'Blučina',
    'Moravský Krumlov',
  ],
  district: 'Brno-venkov',
} as const;

/**
 * Výchozí e-mail obchodníka: sem chodí notifikace o nových objednávkách a na něj odpovídá zákazník (Reply-To).
 * Přepíše se proměnnou prostředí ORDER_EMAIL_TO (Netlify → Site configuration → Environment variables);
 * lze zadat i více adres oddělených čárkou.
 */
export const DEFAULT_ORDER_EMAIL_TO = 'martinmezera1976@gmail.com';

/**
 * Výchozí odesílatel e-mailů. Přepíše se proměnnou prostředí ORDER_EMAIL_FROM.
 * Doména musí být ověřená u poskytovatele e-mailů (Resend).
 */
export const DEFAULT_ORDER_EMAIL_FROM = 'Výrobce lahůdek <objednavky@vyrobcelahudek.cz>';

/** Odkaz na napsání recenze na Googlu (zobrazí se na konci potvrzovacího e-mailu zákazníkovi). */
export const googleReviewUrl = 'https://g.page/r/CVsd2qiBGN5vEBM/review';

/** Odkazy na Facebook (patička a stránka /kontakt). */
export const facebookLinks = [
  { name: 'Potraviny u Haňulky', url: 'https://www.facebook.com/profile.php?id=61576847726940' },
  { name: 'Výrobce lahůdek Pohořelice', url: 'https://www.facebook.com/profile.php?id=61580363417726' },
] as const;

export const siteConfig = {
  name: 'Výrobce lahůdek',
  owner: 'Martin Mezera',
  city: 'Pohořelice',
  slogan: 'Poctivé lahůdky z Pohořelic',

  /** Kontakt pro objednávky. */
  contact: {
    person: 'Martin Mezera',
    /** Všechna telefonní čísla (zobrazují se pod sebou). */
    phones: ['+420 604 332 210', '+420 604 503 010'],
    email: 'objednavky@vyrobcelahudek.cz',
  },

  /** Provozovna a místo osobního odběru. */
  pickup: {
    shopName: 'MůjObchod Potraviny U Haňulky',
    name: 'Potraviny U Haňulky',
    street: 'Vídeňská 576',
    zip: '691 23',
    city: 'Pohořelice',
  },

  /** Provozovatel – povinná identifikace dle zákona. */
  operator: {
    name: 'MEMA Food s.r.o.',
    address: 'Ostrava-Jih, Výškovice, Výškovická 428/159',
    ico: '04313411',
    dic: 'CZ04313411',
    registry: 'C 63188 vedená u Krajského soudu v Ostravě (zápis dne 12. 8. 2015)',
    email: 'objednavky@vyrobcelahudek.cz',
  },
} as const;

export const orderConfig = {
  /**
   * Nejdříve za kolik dní lze vyzvednout (kvůli výrobě) podle hlavní kategorie.
   * V košíku platí maximum ze všech položek (viz src/lib/leadtime.ts).
   */
  leadDays: { 'studena-kuchyne': 1, cukrarna: 2, pekarna: 2 } as Record<MainCategoryId, number>,

  /** Nejdál za kolik dní dopředu lze objednávat. */
  maxAheadDays: 90,

  /**
   * Blokované dny ve formátu 'YYYY-MM-DD' (dovolená, svátky, plná kapacita...).
   * Příklad: ['2026-12-24', '2026-12-25', '2026-12-26']
   */
  blockedDates: [] as string[],

  /**
   * Pevně nastavené zvláštní dny (svátky, zkrácené vyzvednutí). Běžně je nastavuje obsluha sama v administraci
   * (záložka Kalendář → Svátky a zkrácený provoz), tady zůstává jen to, co se musí držet natvrdo.
   * Záznam po 31. 12. 2026 už lze klidně smazat.
   */
  specialDays: [{ from: '2026-12-31', to: '2026-12-31', kind: 'hours', open: '08:00', close: '10:00', note: 'Silvestr' }] as {
    from: string;
    to: string;
    kind: 'closed' | 'hours';
    open?: string;
    close?: string;
    note?: string;
    yearly?: boolean;
  }[],

  /**
   * Okna vyzvednutí podle dne v týdnu (0 = neděle, 1 = pondělí ... 6 = sobota); prázdné pole = zavřeno,
   * v ten den se nevyzvedává. Z oken se odvozují i otevírací hodiny (JSON-LD, /kontakt).
   * Aktuálně: Po–Pá 6:00–17:00, So 7:00–11:00, Ne zavřeno.
   */
  pickupSchedule: {
    0: [],
    1: ['06:00 – 08:00', '08:00 – 10:00', '10:00 – 12:00', '12:00 – 14:00', '14:00 – 17:00'],
    2: ['06:00 – 08:00', '08:00 – 10:00', '10:00 – 12:00', '12:00 – 14:00', '14:00 – 17:00'],
    3: ['06:00 – 08:00', '08:00 – 10:00', '10:00 – 12:00', '12:00 – 14:00', '14:00 – 17:00'],
    4: ['06:00 – 08:00', '08:00 – 10:00', '10:00 – 12:00', '12:00 – 14:00', '14:00 – 17:00'],
    5: ['06:00 – 08:00', '08:00 – 10:00', '10:00 – 12:00', '12:00 – 14:00', '14:00 – 17:00'],
    6: ['07:00 – 09:00', '09:00 – 11:00'],
  } as Record<number, string[]>,

  /** Časové pásmo, podle kterého se počítá "dnes". */
  timeZone: 'Europe/Prague',
};

/** Text upozornění v pokladně (odstoupení od smlouvy). */
export const WITHDRAWAL_NOTICE =
  'Jedná se o čerstvé potraviny podléhající rychlé zkáze – dle § 1837 písm. e) občanského zákoníku nelze od smlouvy odstoupit do 14 dnů.';

/** Informace o obalovém materiálu (košík, potvrzovací e-mail) – účtuje se až při převzetí, není součástí ceny objednávky. */
export const PACKAGING_NOTICE = 'Obalový materiál (krabice apod.) bude naúčtován při převzetí objednávky.';

/** Způsob platby: jediný – při převzetí objednávky (košík, potvrzení, e-maily). */
export const PAYMENT_NOTICE = 'Platba probíhá při převzetí objednávky v provozovně. Předem se nic neplatí.';

/** Text na finálním tlačítku (tlačítková novela – musí zůstat přesně takto). */
export const ORDER_BUTTON_LABEL = 'Objednat s povinností platby';
