import { SITE_URL, DEFAULT_OG_IMAGE, serviceArea, siteConfig } from '../config/site';
import { categories, products } from '../data/products';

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
    logo: absoluteUrl('/images/logo.png'),
    telephone: contact.phone.replace(/\s/g, ''),
    email: operator.email,
    servesCuisine: 'Česká studená kuchyně, chlebíčky, obložené mísy',
    priceRange: '$$',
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

/** ItemList s nabízenými produkty (Product + Offer v CZK). */
export function productListJsonLd() {
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Sortiment – Výrobce lahůdek Pohořelice',
    numberOfItems: products.length,
    itemListElement: products.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Product',
        '@id': `${SITE_URL}/#produkt-${p.id}`,
        name: p.name,
        sku: p.id,
        category: categoryName.get(p.category),
        description: `Složení: ${p.ingredients}.`,
        image: absoluteUrl(p.image),
        brand: { '@type': 'Brand', name: siteConfig.name },
        offers: {
          '@type': 'Offer',
          url: `${SITE_URL}/`,
          price: p.price.toFixed(2),
          priceCurrency: 'CZK',
          availability: 'https://schema.org/InStock',
          seller: { '@id': `${SITE_URL}/#business` },
        },
      },
    })),
  };
}

/** Bezpečná serializace do <script type="application/ld+json"> (ošetří `<`). */
export const serializeJsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');
