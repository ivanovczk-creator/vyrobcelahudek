import type { APIRoute } from 'astro';
import { PLACEHOLDER_IMAGE, productById } from '../../../data/products';
import { getBinary } from '../../../lib/storage';

export const prerender = false;

/**
 * Veřejná fotka produktu. Pokud admin nahrál novou fotku (Netlify Blobs, store `product-images`),
 * vrátí ji; jinak přesměruje na původní statický soubor /images/products/<id>.webp
 * (produkty přidané v administraci bez fotky dostanou zástupný obrázek).
 */
export const GET: APIRoute = async ({ params, url }) => {
  const id = params.id ?? '';
  const product = productById.get(id);
  if (!product && !/^[a-z0-9][a-z0-9_-]{0,100}$/i.test(id)) return new Response('Not found', { status: 404 });

  // S verzí (?v=<čas nahrání>) je adresa neměnná → cache na rok. Nová fotka má novou verzi, tedy novou adresu.
  // Bez verze (staré odkazy, redirect na statický soubor) jen krátká cache – změna se projeví do minuty.
  const versioned = /^\d+$/.test(url.searchParams.get('v') ?? '');
  const shortCache = {
    'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
    'Netlify-CDN-Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
    'Netlify-Vary': 'query=s|v',
  };
  const longCache = {
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Netlify-CDN-Cache-Control': 'public, s-maxage=31536000, immutable',
    'Netlify-Vary': 'query=s|v',
  };
  const cache = shortCache;

  let data: Uint8Array | null = null;
  try {
    data = await getBinary('product-images', id);
  } catch (err) {
    console.error('[product-image] načtení z úložiště selhalo:', err);
  }

  if (!data) {
    if (!product) return new Response(null, { status: 302, headers: { Location: PLACEHOLDER_IMAGE, ...cache } });
    // ?s=sm = menší náhled (480 px) pro karty v katalogu; bez parametru plná fotka (800 px).
    const location = url.searchParams.get('s') === 'sm' ? product.image.replace('/products/', '/products/sm/') : product.image;
    return new Response(null, { status: 302, headers: { Location: location, ...cache } });
  }

  return new Response(data as BodyInit, {
    headers: { 'Content-Type': 'image/webp', 'Content-Length': String(data.byteLength), ...(versioned ? longCache : shortCache) },
  });
};
