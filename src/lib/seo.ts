import { SITE_URL, DEFAULT_OG_IMAGE, facebookLinks, serviceArea, siteConfig } from '../config/site';
import { listPrice } from './weighted';
import {
  categories,
  categoryPath,
  mainCategoryById,
  mainCategoryPath,
  productImageSrc,
  products,
  type Category,
  type MainCategory,
  type Product,
} from '../data/products';
import { MAX_LEAD_DAYS, MIN_LEAD_DAYS } from './leadtime';
import { openingHoursSpecification } from './pickup';

/** Absolutní URL pro cestu v rámci webu. */
export const absoluteUrl = (path: string) => new URL(path, SITE_URL).href;

/** Canonical URL: doména + aktuální cesta (vždy s lomítkem na konci, bez query a hash). */
export function canonicalFor(pathname: string) {
  const clean = pathname.endsWith('/') || /\.[a-z0-9]+$/i.test(pathname) ? pathname : `${pathname}/`;
  return absoluteUrl(clean);
}

/** Kontakt a adresa provozovny – jeden zdroj pravdy pro JSON-LD. */
export function localBusinessJsonLd() {
  const { pickup, contact, operator } = siteConfig;

  return {
    '@context': 'https://schema.org',
    '@type': 'FoodEstablishment',
    '@id': `${SITE_URL}/#business`,
    name: 'Výrobce lahůdek – Potraviny U Haňulky (MEMA Food s.r.o.)',
    url: SITE_URL,
    image: absoluteUrl(DEFAULT_OG_IMAGE),
    logo: absoluteUrl('/images/logo.webp'),
    telephone: contact.phones.map((p) => p.replace(/\s/g, '')),
    email: operator.email,
    sameAs: facebookLinks.map((l) => l.url),
    servesCuisine: 'Česká studená kuchyně, chlebíčky, obložené mísy, zákusky, pekařské výrobky',
    priceRange: '$',
    openingHoursSpecification: openingHoursSpecification(),
    address: {
      '@type': 'PostalAddress',
      streetAddress: pickup.street,
      addressLocality: pickup.city,
      postalCode: pickup.zip,
      addressCountry: 'CZ',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: serviceArea.latitude,
      longitude: serviceArea.longitude,
    },
    areaServed: [
      {
        '@type': 'GeoCircle',
        geoMidpoint: {
          '@type': 'GeoCoordinates',
          latitude: serviceArea.latitude,
          longitude: serviceArea.longitude,
        },
        geoRadius: serviceArea.radiusMeters,
      },
      ...serviceArea.towns.map((name) => ({ '@type': 'City', name })),
      { '@type': 'AdministrativeArea', name: serviceArea.district },
    ],
  };
}

/**
 * Doprava (osobní odběr v Pohořelicích): zdarma, jen ČR. Doba zpracování = předstih objednávky
 * (studená kuchyně +1 den, cukrárna/pekárna +2 dny), doba přepravy 0 dnů (vyzvedává se osobně).
 */
function shippingDetailsJsonLd() {
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: 'CZK' },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'CZ' },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: { '@type': 'QuantitativeValue', minValue: MIN_LEAD_DAYS, maxValue: MAX_LEAD_DAYS, unitCode: 'DAY' },
      transitTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' },
    },
  };
}

/** Vrácení zboží: čerstvé potraviny podléhající rychlé zkáze – odstoupení/vrácení není možné (§ 1837 písm. d) a e) OZ). */
function merchantReturnPolicyJsonLd() {
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'CZ',
    returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
  };
}

/** ItemList s nabízenými produkty (Product + Offer v CZK). Bez parametrů = celý sortiment. */
export function productListJsonLd(options: { name?: string; items?: readonly Product[]; pageUrl?: string } = {}) {
  const { name = 'Sortiment – Výrobce lahůdek Pohořelice', items = products, pageUrl = `${SITE_URL}/` } = options;
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Product',
        '@id': `${SITE_URL}/#produkt-${p.id}`,
        name: p.name,
        sku: p.id,
        category: categoryName.get(p.category),
        description: p.ingredients.trim() ? `Složení: ${p.ingredients.replace(/\s+/g, ' ')}.` : `${p.name} – čerstvá lahůdka z Pohořelic.`,
        image: absoluteUrl(p.custom || p.photoV ? productImageSrc(p) : p.image),
        brand: { '@type': 'Brand', name: siteConfig.name },
        offers: {
          '@type': 'Offer',
          url: pageUrl,
          price: listPrice(p).toFixed(2),
          priceCurrency: 'CZK',
          availability: p.orderDisabled ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
          seller: { '@id': `${SITE_URL}/#business` },
          shippingDetails: shippingDetailsJsonLd(),
          hasMerchantReturnPolicy: merchantReturnPolicyJsonLd(),
        },
      },
    })),
  };
}

/** ItemList produktů jedné (pod)kategorie. */
export function categoryJsonLd(category: Category | MainCategory, items: readonly Product[], path: string) {
  return productListJsonLd({
    name: `${category.name} – Výrobce lahůdek Pohořelice`,
    items,
    pageUrl: absoluteUrl(path),
  });
}

/** Drobečková navigace: Nabídka › Hlavní kategorie [› Podkategorie]. */
export function categoryBreadcrumbJsonLd(category: Category | MainCategory) {
  const crumbs: { name: string; url: string }[] = [{ name: 'Nabídka', url: `${SITE_URL}/` }];
  const main = 'main' in category ? mainCategoryById.get(category.main) : category;
  if (main) crumbs.push({ name: main.name, url: absoluteUrl(mainCategoryPath(main)) });
  if ('main' in category) crumbs.push({ name: category.name, url: absoluteUrl(categoryPath(category)) });

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
  };
}

/** Bezpečná serializace do <script type="application/ld+json"> (ošetří `<`). */
export const serializeJsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');
