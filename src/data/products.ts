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
  | 'pochoutky';

export interface Category {
  id: CategoryId;
  name: string;
}

export interface Product {
  id: string;
  name: string;
  category: CategoryId;
  /** Cena v Kč. */
  price: number;
  /** Složení (text). */
  ingredients: string;
  /** Čísla alergenů dle nařízení EU 1169/2011 (viz ALLERGENS). */
  allergens: number[];
  /** Cesta k fotce v /public. */
  image: string;
  /** Volitelná poznámka zobrazená v detailu. */
  note?: string;
}

/** Číselník alergenů (podle přílohy II nařízení EU č. 1169/2011). */
export const ALLERGENS: Record<number, string> = {
  1: 'Obiloviny obsahující lepek',
  2: 'Korýši',
  3: 'Vejce',
  4: 'Ryby',
  5: 'Arašídy',
  6: 'Sójové boby',
  7: 'Mléko',
  8: 'Skořápkové plody',
  9: 'Celer',
  10: 'Hořčice',
  11: 'Sezamová semena',
  12: 'Oxid siřičitý a siřičitany',
  13: 'Vlčí bob',
  14: 'Měkkýši',
};

const IMG = '/images/placeholder.jpg';

export const categories: Category[] = [
  { id: 'chlebicky', name: 'Chlebíčky' },
  { id: 'mini-chlebicky', name: 'MINI chlebíčky' },
  { id: 'obloz-misy', name: 'Obložené mísy' },
  { id: 'pomazanky-salaty', name: 'Pomazánky a saláty' },
  { id: 'bagety', name: 'Bagety' },
  { id: 'pochoutky', name: 'Pochoutky' },
];

export const products: Product[] = [
  // ───────── Chlebíčky ─────────
  {
    id: 'chl-sunkovy',
    name: 'Chlebíček šunkový',
    category: 'chlebicky',
    price: 35,
    ingredients: 'veka, pařížský salát, vepřová šunka, vejce, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 3, 4, 10],
    image: IMG,
  },
  {
    id: 'chl-deli',
    name: 'Chlebíček deli',
    category: 'chlebicky',
    price: 39,
    ingredients:
      'veka, bramborový salát, vepřová šunka, salám Herkules, sýr plátkový gouda, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 3, 7, 10],
    image: IMG,
  },
  {
    id: 'chl-pul-vejce',
    name: 'Chlebíček s 1/2 vejcem',
    category: 'chlebicky',
    price: 39,
    ingredients:
      'veka, bramborový salát, vepřová šunka, 1/2 vejce, majonézový přeliv, sterilovaný okurek, sterilovaná paprika, pórek',
    allergens: [1, 3, 10],
    image: IMG,
  },
  {
    id: 'chl-pivni',
    name: 'Chlebíček pivní',
    category: 'chlebicky',
    price: 35,
    ingredients: 'veka, pivní salám, strouhaný sýr eidam, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 7],
    image: IMG,
  },
  {
    id: 'chl-debrecinsky',
    name: 'Chlebíček debrecínský',
    category: 'chlebicky',
    price: 37,
    ingredients:
      'veka, bramborový salát, debrecínka, sterilovaný okurek, strouhaný sýr eidam, sterilovaná paprika',
    allergens: [1, 3, 7, 10],
    image: IMG,
  },
  {
    id: 'chl-syrovy',
    name: 'Chlebíček sýrový',
    category: 'chlebicky',
    price: 35,
    ingredients:
      'veka, tavený sýr, sýr plátkový gouda, čerstvý salát, rajče, sterilovaný okurek, sterilovaná paprika, pórek',
    allergens: [1, 7],
    image: IMG,
  },
  {
    id: 'chl-maxi-delux',
    name: 'MAXI chlebíček de Lux',
    category: 'chlebicky',
    price: 49,
    ingredients:
      'veka, pařížský salát, vepřová šunka, salám torero, salám pivní, strouhaný sýr eidam, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 3, 4, 7, 10],
    image: IMG,
  },
  {
    id: 'chl-maxi-moravsky',
    name: 'MAXI chlebíček Moravský',
    category: 'chlebicky',
    price: 49,
    ingredients:
      'veka, bramborový salát, moravské uzené, vejce, strouhaný sýr eidam, sterilovaný okurek, sterilovaná paprika',
    allergens: [1, 3, 7, 10],
    image: IMG,
  },

  // ───────── MINI chlebíčky ─────────
  {
    id: 'mini-chlebicky',
    name: 'MINI chlebíčky',
    category: 'mini-chlebicky',
    price: 22,
    ingredients: 'složení dle dohody (upravte v poznámce k objednávce)',
    allergens: [1],
    image: IMG,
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
    image: IMG,
  },
  {
    id: 'misa-syrova',
    name: 'Sýrová mísa',
    category: 'obloz-misy',
    price: 750,
    ingredients:
      'plátkový sýr gouda, čerstvý salát, hroznové víno, blaťácké zlato s pepřem, blaťácké zlato s ořechem, blaťácké zlato zauzené, jadel kořeněný, jadel bílý, korbačíky, niva, hermelín, balkánský sýr, balkánský sýr kořeněný, ředkvičky',
    allergens: [7, 8],
    image: IMG,
  },

  // ───────── Pomazánky a saláty ─────────
  {
    id: 'pom-parizsky',
    name: 'Pařížský salát 150g',
    category: 'pomazanky-salaty',
    price: 39,
    ingredients:
      'majonéza, výrobní salám, sterilovaný okurek, hrášek, cibule, hořčice, cukr, worcester, sůl, ocet, pepř',
    allergens: [3, 4, 10],
    image: IMG,
  },
  {
    id: 'pom-vajickovy',
    name: 'Vajíčkový salát 150g',
    category: 'pomazanky-salaty',
    price: 42,
    ingredients: 'vejce, majonéza, hořčice, sterilovaný okurek, cibule, sůl, cukr',
    allergens: [3, 10],
    image: IMG,
  },
  {
    id: 'pom-hermelinovy',
    name: 'Hermelínový salát 150g',
    category: 'pomazanky-salaty',
    price: 45,
    ingredients: 'majonéza, hermelín, šunka, vejce, tavený sýr, cibule, mléko, sůl',
    allergens: [3, 7, 10],
    image: IMG,
  },
  {
    id: 'pom-tunakova',
    name: 'Tuňáková pomazánka 150g',
    category: 'pomazanky-salaty',
    price: 49,
    ingredients: 'tuňák, majonéza, margarín, vejce, cibule, hořčice, sůl, pepř',
    allergens: [3, 4, 10],
    image: IMG,
  },
  {
    id: 'pom-tvaruzkova',
    name: 'Tvarůžková pomazánka 150g',
    category: 'pomazanky-salaty',
    price: 45,
    ingredients: 'majonéza, tvarůžky, pomazánkové máslo, mléko, tavený sýr, cibule, pepř',
    allergens: [3, 7, 10],
    image: IMG,
  },
  {
    id: 'pom-tvarohovo-porkova',
    name: 'Tvarohovo-pórková pomazánka 150g',
    category: 'pomazanky-salaty',
    price: 39,
    ingredients: 'tvaroh, majonéza, pórek, cibule, hořčice, sůl',
    allergens: [3, 7, 10],
    image: IMG,
  },
  {
    id: 'pom-salamova',
    name: 'Salámová pomazánka 150g',
    category: 'pomazanky-salaty',
    price: 39,
    ingredients: 'salám gothaj, majonéza, tavený sýr, feferonky, pomazánkové máslo, hořčice, sůl',
    allergens: [3, 7, 10],
    image: IMG,
  },
  {
    id: 'pom-niva',
    name: 'Pomazánka z nivy 150g',
    category: 'pomazanky-salaty',
    price: 45,
    ingredients: 'pomazánkové máslo, niva, majonéza, mléko, pepř',
    allergens: [3, 7, 10],
    image: IMG,
  },
  {
    id: 'pom-cesnekova',
    name: 'Česneková pomazánka 150g',
    category: 'pomazanky-salaty',
    price: 42,
    ingredients: 'majonéza, tavený sýr, pomazánkové máslo, sýr eidam, česnek čerstvý',
    allergens: [3, 7, 10],
    image: IMG,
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
    image: IMG,
  },
  {
    id: 'bag-delux',
    name: 'Bageta de Lux',
    category: 'bagety',
    price: 69,
    ingredients:
      'bageta, pařížský salát, pivní salám, sterilovaný okurek, plátkový sýr gouda, čerstvý salát, vejce, sterilovaná paprika',
    allergens: [1, 3, 4, 7, 10],
    image: IMG,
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
    image: IMG,
  },
  {
    id: 'poch-lahudkove-vejce',
    name: 'Lahůdkové vejce',
    category: 'pochoutky',
    price: 45,
    ingredients: 'pařížský salát, aspik, vejce, salám junior, paprika, hrášek',
    allergens: [3, 4, 10],
    image: IMG,
  },
];

export const productById = new Map(products.map((p) => [p.id, p]));

export const formatPrice = (value: number) =>
  `${new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 }).format(value)}\u00a0Kč`;
