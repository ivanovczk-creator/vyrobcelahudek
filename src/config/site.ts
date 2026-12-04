import type { MainCategoryId } from '../data/products';

/**
 * Centrální nastavení webu a e-shopu.
 * Vše, co se bude měnit (účet, blokované dny, kontakty), je tady.
 */

/** IBAN pro QR platbu (SPAYD) – vždy bez mezer. */
export const PAYMENT_IBAN = 'CZ9308000000004022381359';

/** IBAN pro zobrazení člověku (po čtveřicích). */
export const PAYMENT_IBAN_FORMATTED = PAYMENT_IBAN.replace(/(.{4})(?=.)/g, '$1 ');

export const paymentConfig = {
  iban: PAYMENT_IBAN,
  /** IBAN formátovaný pro zobrazení: CZ93 0800 0000 0040 2238 1359. */
  ibanFormatted: PAYMENT_IBAN_FORMATTED,
  /** Číslo účtu v tuzemském tvaru. */
  accountNumber: '4022381359/0800',
  /** Jméno příjemce (zobrazí se v bankovní aplikaci). */
  recipientName: 'MEMA Food s.r.o.',
  currency: 'CZK',
  /** Záloha (Kč) předem přes QR při volbě „platba při vyzvednutí“; nabízí se jen u objednávek nad tuto částku. */
  depositAmount: 100,
  /** Zpráva pro příjemce – bez diakritiky, bez znaku '*'. */
  message: 'Objednavka lahudek',
} as const;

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
    'Vranovice',
    'Pasohlávky',
    'Blučina',
    'Moravský Krumlov',
  ],
  district: 'Brno-venkov',
} as const;

/** E-mail obchodníka: sem chodí notifikace o nových objednávkách a na něj odpovídá zákazník (Reply-To). */
export const ORDER_NOTIFICATION_EMAIL = 'martinmezera@volny.cz';

/**
 * Výchozí odesílatel e-mailů. Přepíše se proměnnou prostředí ORDER_EMAIL_FROM.
 * Doména musí být ověřená u poskytovatele e-mailů (Resend).
 */
export const DEFAULT_ORDER_EMAIL_FROM = 'Výrobce lahůdek <objednavky@vyrobcelahudek.cz>';

/** Odkaz na napsání recenze na Googlu (zobrazí se na konci potvrzovacího e-mailu zákazníkovi). */
export const googleReviewUrl = 'https://g.page/r/CVsd2qiBGN5vEBM/review';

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
    email: 'martinmezera@volny.cz',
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
    email: 'martinmezera@volny.cz',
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
   * Blokované dny v týdnu (0 = neděle, 1 = pondělí ... 6 = sobota).
   * Příklad: [0] = v neděli se nevyzvedává.
   */
  blockedWeekdays: [] as number[],

  /** Nabízená okna vyzvednutí. */
  pickupTimes: ['08:00 – 10:00', '10:00 – 12:00', '12:00 – 14:00', '14:00 – 17:00'] as string[],

  /** Časové pásmo, podle kterého se počítá "dnes". */
  timeZone: 'Europe/Prague',
};

/** Text upozornění v pokladně (odstoupení od smlouvy). */
export const WITHDRAWAL_NOTICE =
  'Jedná se o čerstvé potraviny podléhající rychlé zkáze – dle § 1837 písm. e) občanského zákoníku nelze od smlouvy odstoupit do 14 dnů.';

/** Informace o obalovém materiálu (košík, potvrzovací e-mail) – účtuje se až při převzetí, není součástí ceny objednávky. */
export const PACKAGING_NOTICE = 'Obalový materiál (krabice apod.) bude naúčtován při převzetí objednávky.';

/** Text na finálním tlačítku (tlačítková novela – musí zůstat přesně takto). */
export const ORDER_BUTTON_LABEL = 'Objednat s povinností platby';
