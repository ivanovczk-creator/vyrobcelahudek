/**
 * Všechny produkty e-shopu na jednom místě.
 * Upravte ceny, složení a fotky přímo tady.
 *
 * Alergeny jsou odvozené ze složení – před spuštěním je prosím ověřte
 * podle skutečných receptur a dodavatelských listů (zejm. uzeniny, bramborový salát).
 * Fotky nahrajte do /public/images/ a změňte `image`.
 */

export type CategoryId =
  | 'chlebicky'
  | 'mini-chlebicky'
  | 'obloz-misy'
  | 'pomazanky-salaty'
  | 'bagety'
  | 'pochoutky'
  | 'zakusky'
  | 'dorty'
  | 'mini-zakusky'
  | 'pekarske-vyrobky';

/** Hlavní kategorie (první úroveň): Studená kuchyně / Cukrárna / Pekárna. */
export type MainCategoryId = 'studena-kuchyne' | 'cukrarna' | 'pekarna';

export interface MainCategory {
  id: MainCategoryId;
  name: string;
  /** Adresa stránky: /kategorie/<slug>/ */
  slug: string;
  h1: string;
  title: string;
  description: string;
  intro: string;
  /** Text, který se zobrazí, dokud v sekci nejsou žádné produkty. */
  emptyText: string;
}

export interface Category {
  id: CategoryId;
  /** Hlavní kategorie, do které podkategorie patří. */
  main: MainCategoryId;
  name: string;
  /** Adresa stránky kategorie: /kategorie/<slug>/ */
  slug: string;
  /** H1 stránky kategorie. */
  h1: string;
  /** <title> stránky kategorie (včetně názvu webu). */
  title: string;
  /** <meta name="description"> stránky kategorie. */
  description: string;
  /** Krátký úvodní text (1–2 věty) nad produkty. */
  intro: string;
}

/** Omezení času vyzvednutí v daný den v týdnu (0 = neděle … 6 = sobota); čas ve tvaru HH:MM. */
export interface PickupHours {
  day: number;
  from: string;
  to: string;
}

export interface Product {
  id: string;
  name: string;
  category: CategoryId;
  /** Cena v Kč. */
  price: number;
  /** Váha / gramáž jako text (např. „120 g“, „1,2 kg“); bez hodnoty se nezobrazuje. Nastavuje se v administraci. */
  weight?: string;
  /** Prodej na váhu: zákazník může zvolit libovolnou gramáž (viz lib/weighted.ts). Nastavuje se v administraci. */
  isWeighted?: boolean;
  /** Váha výchozí krabičky v gramech; `price` je cena této krabičky. U vážených produktů z ní vychází `weight`. */
  defaultWeightGrams?: number;
  /** Minimální objednávka v gramech (výchozí 100). */
  minWeightGrams?: number;
  /** Cena za 1000 g; bez ní se cena dopočítá poměrně z ceny výchozí krabičky. */
  pricePerKg?: number;
  /**
   * Dny v týdnu (0 = neděle ... 6 = sobota), kdy lze produkt vyzvednout (např. zákusky jen v úterý a v pátek).
   * Bez hodnoty / prázdné = každý den, kdy se vyzvedává. Nastavuje se v administraci.
   */
  pickupDays?: number[];
  /** Omezení času vyzvednutí v jednotlivých dnech (chybějící den = celá otevírací doba). */
  pickupHours?: PickupHours[];
  /** Dočasně nelze objednat přes e-shop (např. přes svátky) – produkt zůstane vidět, jen ho nepůjde přidat do košíku. Nastavuje se v administraci. */
  orderDisabled?: boolean;
  /** Složení (text). */
  ingredients: string;
  /** Čísla alergenů dle nařízení EU 1169/2011 (viz ALLERGENS). */
  allergens: number[];
  /** Cesta k fotce v /public. */
  image: string;
  /** Čas (ms) nahrání fotky v administraci; chybí = platí statická fotka `image`. Používá se jako verze v URL. */
  photoV?: number;
  /** Volitelná poznámka zobrazená v detailu. */
  note?: string;
  /** Produkt přidaný v administraci (Netlify Blobs); vestavěné produkty z tohoto souboru ho nemají. */
  custom?: boolean;
}

/** Číselník alergenů je ve sdíleném souboru allergens.ts (zde jen re-export kvůli zpětné kompatibilitě importů). */
export { ALLERGENS, ALLERGEN_SHORT, ALLERGEN_IDS, allergenSummary, parseAllergens } from './allergens';

/** Popisný alt text fotky produktu (název + lokalita) – pro přístupnost a Google Obrázky. */
export const productImageAlt = (name: string): string => `${name} – Výrobce lahůdek Pohořelice`;

/** Fotky leží v /public/images/products/ a jmenují se podle id produktu (např. chl-sunkovy.webp). */
const productImage = (id: string) => `/images/products/${id}.webp`;

/**
 * Adresa fotky pro zobrazení v obchodě: vrací fotku nahranou v administraci (Netlify Blobs),
 * jinak přesměruje na původní statický soubor. `Product.image` zůstává statická cesta (JSON-LD, záloha).
 */
export const productImageUrl = (id: string) => `/api/product-image/${id}`;

/**
 * Nejrychlejší adresa fotky: statický soubor (karta = náhled 480 px ve /products/sm/), který se cachuje týden
 * bez zásahu serverové funkce. Jen fotka nahraná v administraci (`photoV`) jde přes API s verzí v URL,
 * takže se po výměně načte nová a jinak se cachuje „navždy“.
 */
export const productImageSrc = (p: Pick<Product, 'id' | 'image' | 'photoV'>, small = false): string => {
  if (p.photoV) return `${productImageUrl(p.id)}?v=${p.photoV}`;
  return small && p.image.startsWith('/images/products/') && p.image !== PLACEHOLDER_IMAGE ? p.image.replace('/products/', '/products/sm/') : p.image;
};

const TITLE_SUFFIX = 'Výrobce lahůdek – Martin Mezera';

export const mainCategories: MainCategory[] = [
  {
    id: 'studena-kuchyne',
    name: 'Studená kuchyně',
    slug: 'studena-kuchyne',
    h1: 'Studená kuchyně z Pohořelic',
    title: `Studená kuchyně Pohořelice – chlebíčky, mísy, saláty | ${TITLE_SUFFIX}`,
    description:
      'Studená kuchyně z Pohořelic: chlebíčky, MINI chlebíčky, obložené mísy, pomazánky, saláty, bagety a pochoutky. Čerstvě na objednávku, online objednávka a osobní odběr v Pohořelicích.',
    intro:
      'Chlebíčky, obložené mísy, pomazánky, saláty, bagety i pochoutky připravujeme ručně z čerstvých surovin podle tradičních receptur. Objednejte online a vyzvedněte v Pohořelicích.',
    emptyText: 'Sortiment studené kuchyně právě doplňujeme.',
  },
  {
    id: 'cukrarna',
    name: 'Cukrárna',
    slug: 'cukrarna',
    h1: 'Cukrárna z Pohořelic – zákusky a dorty',
    title: `Cukrárna Pohořelice – zákusky a dorty | ${TITLE_SUFFIX}`,
    description:
      'Cukrárna z Pohořelic: domácí zákusky, mini zákusky a dorty na objednávku. Online objednávka a osobní odběr v Pohořelicích (okolí Brno-venkov).',
    intro: 'Zákusky, mini zákusky a dorty na oslavy i na každý den. Vyrábíme čerstvě na objednávku a vyzvednete je v Pohořelicích.',
    emptyText: 'Sortiment cukrárny právě doplňujeme – brzy tu najdete zákusky, mini zákusky i dorty.',
  },
  {
    id: 'pekarna',
    name: 'Pekárna',
    slug: 'pekarna',
    h1: 'Pekárna z Pohořelic',
    title: `Pekárna Pohořelice – pekařské výrobky | ${TITLE_SUFFIX}`,
    description:
      'Pekárna z Pohořelic: čerstvé pekařské výrobky na objednávku. Online objednávka a osobní odběr v Pohořelicích (okolí Brno-venkov).',
    intro: 'Čerstvé pekařské výrobky na objednávku. Objednejte online a vyzvedněte osobně v Pohořelicích.',
    emptyText: 'Sortiment pekárny právě doplňujeme – brzy tu najdete čerstvé pekařské výrobky.',
  },
];

export const mainCategoryById = new Map(mainCategories.map((c) => [c.id, c]));
export const mainCategoryPath = (c: MainCategory) => `/kategorie/${c.slug}/`;

export const categories: Category[] = [
  {
    id: 'chlebicky',
    main: 'studena-kuchyne',
    name: 'Chlebíčky',
    slug: 'chlebicky',
    h1: 'Chlebíčky z Pohořelic',
    title: `Chlebíčky Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Čerstvé ručně dělané chlebíčky z Pohořelic – šunkové, deli, sýrové, pivní i MAXI. Objednejte online a vyzvedněte osobně v Pohořelicích, okolí Židlochovice, Rajhrad, Ivančice.',
    intro:
      'Klasické chlebíčky šunkové, deli, sýrové či pivní i velké MAXI chlebíčky připravujeme ručně z čerstvých surovin. Objednejte online a vyzvedněte osobně v Pohořelicích.',
  },
  {
    id: 'mini-chlebicky',
    main: 'studena-kuchyne',
    name: 'MINI chlebíčky',
    slug: 'mini-chlebicky',
    h1: 'MINI chlebíčky z Pohořelic',
    title: `MINI chlebíčky Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'MINI chlebíčky na oslavy a firemní akce z Pohořelic. Vyrábíme čerstvé na objednávku, online objednávka a osobní odběr v Pohořelicích (okolí Brno-venkov).',
    intro:
      'Malé chlebíčky na jedno sousto, ideální na oslavy, firemní akce i rodinné posezení. Vyrábíme je čerstvé na objednávku podle vašeho výběru.',
  },
  {
    id: 'obloz-misy',
    main: 'studena-kuchyne',
    name: 'Obložené mísy',
    slug: 'oblozene-misy',
    h1: 'Obložené mísy z Pohořelic',
    title: `Obložené mísy Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Obložené mísy – salámová a sýrová – z Pohořelic na oslavy i firemní akce. Čerstvě na objednávku, online objednávka a osobní odběr v Pohořelicích u D52.',
    intro:
      'Salámová a sýrová mísa plná čerstvě naaranžovaných lahůdek pro oslavy i firemní akce. Objednejte předem online a vyzvedněte v Pohořelicích.',
  },
  {
    id: 'pomazanky-salaty',
    main: 'studena-kuchyne',
    name: 'Pomazánky a saláty',
    slug: 'pomazanky-a-salaty',
    h1: 'Pomazánky a saláty z Pohořelic',
    title: `Pomazánky a saláty Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Domácí pomazánky a saláty z Pohořelic – pařížský, vajíčkový, hermelínový salát, tuňáková, tvarůžková či česneková pomazánka. Online objednávka, odběr v Pohořelicích.',
    intro:
      'Pomazánky a saláty v krabičkách 130 g (tuňáková 125 g), 250 g, 500 g nebo 1 000 g – pařížský, vajíčkový nebo hermelínový salát, tuňáková, tvarůžková, salámová či česneková pomazánka a další.',
  },
  {
    id: 'bagety',
    main: 'studena-kuchyne',
    name: 'Bagety',
    slug: 'bagety',
    h1: 'Bagety z Pohořelic',
    title: `Bagety Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Čerstvě obložené bagety Exclusive a de Lux z Pohořelic na svačinu, oběd i raut. Online objednávka a osobní odběr v Pohořelicích.',
    intro:
      'Bagety Exclusive a de Lux čerstvě obložené na objednávku – na svačinu, oběd i na raut. Objednejte online a vyzvedněte v Pohořelicích.',
  },
  {
    id: 'pochoutky',
    main: 'studena-kuchyne',
    name: 'Pochoutky',
    slug: 'pochoutky',
    h1: 'Pochoutky z Pohořelic',
    title: `Pochoutky Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Obložená a lahůdková vejce z Pohořelic jako chutný doplněk k mísám a chlebíčkům. Čerstvě na objednávku, online objednávka a odběr v Pohořelicích.',
    intro:
      'Obložená a lahůdková vejce jako chutný doplněk k mísám a chlebíčkům na vaši oslavu. Vyrábíme čerstvě na objednávku.',
  },
  {
    id: 'zakusky',
    main: 'cukrarna',
    name: 'Zákusky',
    slug: 'zakusky',
    h1: 'Zákusky z Pohořelic',
    title: `Zákusky Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Domácí zákusky z Pohořelic na oslavy i k odpolední kávě. Čerstvě na objednávku, online objednávka a osobní odběr v Pohořelicích.',
    intro: 'Domácí zákusky pro oslavy i k odpolední kávě. Vyrábíme je čerstvé na objednávku.',
  },
  {
    id: 'dorty',
    main: 'cukrarna',
    name: 'Dorty',
    slug: 'dorty',
    h1: 'Dorty z Pohořelic',
    title: `Dorty Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Dorty na objednávku z Pohořelic – narozeninové, svatební i na firemní akce. Online objednávka a osobní odběr v Pohořelicích.',
    intro: 'Dorty na narozeniny, svatby i firemní oslavy. Vyrábíme je na objednávku podle vašeho přání.',
  },
  {
    id: 'mini-zakusky',
    main: 'cukrarna',
    name: 'Mini zákusky',
    slug: 'mini-zakusky',
    h1: 'Mini zákusky z Pohořelic',
    title: `Mini zákusky Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Mini zákusky na jedno sousto z Pohořelic na oslavy, svatby a firemní akce. Čerstvě na objednávku, osobní odběr v Pohořelicích.',
    intro: 'Malé zákusky na jedno sousto – ideální na oslavy, svatby a firemní akce.',
  },
  {
    id: 'pekarske-vyrobky',
    main: 'pekarna',
    name: 'Pekařské výrobky',
    slug: 'pekarske-vyrobky',
    h1: 'Pekařské výrobky z Pohořelic',
    title: `Pekařské výrobky Pohořelice | ${TITLE_SUFFIX}`,
    description:
      'Čerstvé pekařské výrobky z Pohořelic na objednávku. Online objednávka a osobní odběr v Pohořelicích.',
    intro: 'Čerstvé pekařské výrobky na objednávku. Objednejte online a vyzvedněte v Pohořelicích.',
  },
];

export const categoryById = new Map(categories.map((c) => [c.id, c]));
export const categoryPath = (c: Category) => `/kategorie/${c.slug}/`;

/** Hlavní kategorie, do které patří podkategorie (a tedy i produkt). */
export const mainOfCategory = (id: CategoryId): MainCategoryId => categoryById.get(id)?.main ?? 'studena-kuchyne';
export const mainOfProduct = (p: Pick<Product, 'category'>): MainCategoryId => mainOfCategory(p.category);

/** Podkategorie jedné hlavní kategorie (v pořadí definice). */
export const subcategoriesOf = (main: MainCategoryId) => categories.filter((c) => c.main === main);

/** Seřadí produkty podle pořadí podkategorií (vestavěné i přidané v administraci); jinak zachová pořadí. */
export function sortByCategory<T extends Pick<Product, 'category'>>(items: readonly T[]): T[] {
  const order = new Map(categories.map((c, i) => [c.id, i]));
  return [...items].sort((a, b) => (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99));
}

/** Zástupná fotka pro produkty bez nahrané fotky (typicky přidané v administraci). */
export const PLACEHOLDER_IMAGE = '/images/products/placeholder.svg';

export const products: Product[] = [
  // ───────── Chlebíčky ─────────
  {
    id: 'chl-sunkovy',
    name: 'Chlebíček šunkový',
    category: 'chlebicky',
    price: 35,
    ingredients: 'veka, pařížský salát, vepřová šunka, vejce, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 3, 4, 10],
    image: productImage('chl-sunkovy'),
  },
  {
    id: 'chl-deli',
    name: 'Chlebíček deli',
    category: 'chlebicky',
    price: 39,
    ingredients:
      'veka, bramborový salát, vepřová šunka, salám Herkules, sýr plátkový gouda, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 3, 7, 10],
    image: productImage('chl-deli'),
  },
  {
    id: 'chl-pul-vejce',
    name: 'Chlebíček s 1/2 vejcem',
    category: 'chlebicky',
    price: 39,
    ingredients:
      'veka, bramborový salát, vepřová šunka, 1/2 vejce, majonézový přeliv, sterilovaný okurek, sterilovaná paprika, pórek',
    allergens: [1, 3, 10],
    image: productImage('chl-pul-vejce'),
  },
  {
    id: 'chl-pivni',
    name: 'Chlebíček pivní',
    category: 'chlebicky',
    price: 35,
    ingredients: 'veka, pivní salám, strouhaný sýr eidam, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 7],
    image: productImage('chl-pivni'),
  },
  {
    id: 'chl-debrecinsky',
    name: 'Chlebíček debrecínský',
    category: 'chlebicky',
    price: 37,
    ingredients:
      'veka, bramborový salát, debrecínka, sterilovaný okurek, strouhaný sýr eidam, sterilovaná paprika',
    allergens: [1, 3, 7, 10],
    image: productImage('chl-debrecinsky'),
  },
  {
    id: 'chl-syrovy',
    name: 'Chlebíček sýrový',
    category: 'chlebicky',
    price: 35,
    ingredients:
      'veka, tavený sýr, sýr plátkový gouda, čerstvý salát, rajče, sterilovaný okurek, sterilovaná paprika, pórek',
    allergens: [1, 7],
    image: productImage('chl-syrovy'),
  },
  {
    id: 'chl-maxi-delux',
    name: 'MAXI chlebíček de Lux',
    category: 'chlebicky',
    price: 49,
    ingredients:
      'veka, pařížský salát, vepřová šunka, salám torero, salám pivní, strouhaný sýr eidam, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 3, 4, 7, 10],
    image: productImage('chl-maxi-delux'),
  },
  {
    id: 'chl-maxi-moravsky',
    name: 'MAXI chlebíček Moravský',
    category: 'chlebicky',
    price: 49,
    ingredients:
      'veka, bramborový salát, moravské uzené, vejce, strouhaný sýr eidam, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 3, 7, 10],
    image: productImage('chl-maxi-moravsky'),
  },

  // ───────── MINI chlebíčky ─────────
  {
    id: 'mini-chlebicky',
    name: 'MINI chlebíčky',
    category: 'mini-chlebicky',
    price: 22,
    ingredients: 'složení dle dohody (upravte v poznámce k objednávce)',
    allergens: [1],
    image: productImage('mini-chlebicky'),
    note: 'Cena za 1 kus. Složení upřesněte v poznámce k objednávce. Další alergeny podle zvoleného složení – rádi poradíme.',
  },

  // ───────── Obložené mísy ─────────
  {
    id: 'misa-salamova',
    name: 'Salámová mísa',
    category: 'obloz-misy',
    price: 690,
    ingredients:
      'pařížský salát, čerstvý salát, pivní salám, salám herkules, sýr plátkový gouda, vepřová šunka, salám torero, vejce, majonézový přeliv, debrecínka, salám se sýrem',
    allergens: [3, 4, 7, 10],
    image: productImage('misa-salamova'),
  },
  {
    id: 'misa-syrova',
    name: 'Sýrová mísa',
    category: 'obloz-misy',
    price: 750,
    ingredients:
      'plátkový sýr gouda, čerstvý salát, hroznové víno, blaťácké zlato s pepřem, blaťácké zlato s ořechem, blaťácké zlato zauzené, jadel kořeněný, jadel bílý, korbačíky, niva, hermelín, balkánský sýr, balkánský sýr kořeněný, ředkvičky',
    allergens: [7, 8],
    image: productImage('misa-syrova'),
  },

  // ───────── Pomazánky a saláty ─────────
  {
    id: 'pom-parizsky',
    name: 'Pařížský salát',
    category: 'pomazanky-salaty',
    price: 26,
    weight: '130 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 130,
    minWeightGrams: 100,
    pricePerKg: 200,
    ingredients:
      'majonéza, výrobní salám, sterilovaný okurek, hrášek, cibule, hořčice, cukr, worcester, sůl, ocet, pepř',
    allergens: [3, 4, 10],
    image: productImage('pom-parizsky'),
  },
  {
    id: 'pom-vajickovy',
    name: 'Vajíčkový salát',
    category: 'pomazanky-salaty',
    price: 36.4,
    weight: '130 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 130,
    minWeightGrams: 100,
    pricePerKg: 280,
    ingredients: 'vejce, majonéza, hořčice, sterilovaný okurek, cibule, sůl, cukr',
    allergens: [3, 10],
    image: productImage('pom-vajickovy'),
  },
  {
    id: 'pom-hermelinovy',
    name: 'Hermelínový salát',
    category: 'pomazanky-salaty',
    price: 42.34,
    weight: '130 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 130,
    minWeightGrams: 100,
    pricePerKg: 325.7,
    ingredients: 'majonéza, hermelín, šunka, vejce, tavený sýr, cibule, mléko, sůl',
    allergens: [3, 7, 10],
    image: productImage('pom-hermelinovy'),
  },
  {
    id: 'pom-tunakova',
    name: 'Tuňáková pomazánka',
    category: 'pomazanky-salaty',
    price: 45.9,
    weight: '125 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 125,
    minWeightGrams: 100,
    pricePerKg: 367.2,
    ingredients: 'tuňák, majonéza, margarín, vejce, cibule, hořčice, sůl, pepř',
    allergens: [3, 4, 10],
    image: productImage('pom-tunakova'),
  },
  {
    id: 'pom-tvaruzkova',
    name: 'Tvarůžková pomazánka',
    category: 'pomazanky-salaty',
    price: 42.52,
    weight: '130 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 130,
    minWeightGrams: 100,
    pricePerKg: 327.1,
    ingredients: 'majonéza, tvarůžky, pomazánkové máslo, mléko, tavený sýr, cibule, pepř',
    allergens: [3, 7, 10],
    image: productImage('pom-tvaruzkova'),
  },
  {
    id: 'pom-tvarohovo-porkova',
    name: 'Tvarohovo-pórková pomazánka',
    category: 'pomazanky-salaty',
    price: 26.85,
    weight: '130 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 130,
    minWeightGrams: 100,
    pricePerKg: 206.5,
    ingredients: 'tvaroh, majonéza, pórek, cibule, hořčice, sůl',
    allergens: [3, 7, 10],
    image: productImage('pom-tvarohovo-porkova'),
  },
  {
    id: 'pom-salamova',
    name: 'Salámová pomazánka',
    category: 'pomazanky-salaty',
    price: 32.88,
    weight: '130 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 130,
    minWeightGrams: 100,
    pricePerKg: 252.9,
    ingredients: 'salám gothaj, majonéza, tavený sýr, feferonky, pomazánkové máslo, hořčice, sůl',
    allergens: [3, 7, 10],
    image: productImage('pom-salamova'),
  },
  {
    id: 'pom-niva',
    name: 'Pomazánka z nivy',
    category: 'pomazanky-salaty',
    price: 41.69,
    weight: '130 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 130,
    minWeightGrams: 100,
    pricePerKg: 320.7,
    ingredients: 'pomazánkové máslo, niva, majonéza, mléko, pepř',
    allergens: [3, 7, 10],
    image: productImage('pom-niva'),
  },
  {
    id: 'pom-cesnekova',
    name: 'Česneková pomazánka',
    category: 'pomazanky-salaty',
    price: 40.77,
    weight: '130 / 250 / 500 / 1000 g',
    isWeighted: true,
    defaultWeightGrams: 130,
    minWeightGrams: 100,
    pricePerKg: 313.6,
    ingredients: 'majonéza, tavený sýr, pomazánkové máslo, sýr eidam, česnek čerstvý',
    allergens: [3, 7, 10],
    image: productImage('pom-cesnekova'),
  },

  // ───────── Bagety ─────────
  {
    id: 'bag-exclusive',
    name: 'Bageta exclusive',
    category: 'bagety',
    price: 69,
    ingredients:
      'bageta cereální, bramborový salát, vepřová šunka, sýr plátkový gouda, čerstvý salát, vejce, sterilovaná paprika',
    allergens: [1, 3, 7, 10],
    image: productImage('bag-exclusive'),
  },
  {
    id: 'bag-delux',
    name: 'Bageta de Lux',
    category: 'bagety',
    price: 69,
    ingredients:
      'bageta, pařížský salát, pivní salám, sterilovaný okurek, plátkový sýr gouda, čerstvý salát, vejce, sterilovaná paprika',
    allergens: [1, 3, 4, 7, 10],
    image: productImage('bag-delux'),
  },

  // ───────── Pochoutky ─────────
  {
    id: 'poch-oblozene-vejce',
    name: 'Obložené vejce',
    category: 'pochoutky',
    price: 45,
    ingredients:
      'bramborový salát, vejce, majonézový přeliv, pivní salám, gouda, sterilovaný okurek, červená paprika',
    allergens: [3, 7, 10],
    image: productImage('poch-oblozene-vejce'),
  },
  {
    id: 'poch-lahudkove-vejce',
    name: 'Lahůdkové vejce',
    category: 'pochoutky',
    price: 45,
    ingredients: 'pařížský salát, aspik, vejce, salám junior, paprika, hrášek',
    allergens: [3, 4, 10],
    image: productImage('poch-lahudkove-vejce'),
  },
];

export const productById = new Map(products.map((p) => [p.id, p]));

/** Celé koruny bez desetinných míst (35 Kč), jinak vždy na haléře (42,50 Kč). */
export const formatPrice = (value: number) =>
  `${new Intl.NumberFormat('cs-CZ', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value)}\u00a0Kč`;
