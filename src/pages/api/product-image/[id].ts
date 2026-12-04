import type { APIRoute } from 'astro';
import { productById } from '../../../data/products';
import { getBinary } from '../../../lib/storage';

export const prerender = false;

/**
 * Veřejná fotka produktu. Pokud admin nahrál novou fotku (Netlify Blobs, store `product-images`),
 * vrátí ji; jinak přesměruje na původní statický soubor /images/products/<id>.webp.
 */
export const GET: APIRoute = async ({ params, url }) => {
  const id = params.id ?? '';
  const product = productById.get(id);
  if (!product) return new Response('Not found', { status: 404 });

  // Krátká cache v prohlížeči i na CDN – nová fotka se projeví do minuty.
  const cache = {
    'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
    'Netlify-CDN-Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
  };

  let data: Uint8Array | null = null;
  try {
    data = await getBinary('product-images', id);
  } catch (err) {
    console.error('[product-image] načtení z úložiště selhalo:', err);
  }

  if (!data) {
    // ?s=sm = menší náhled (480 px) pro karty v katalogu; bez parametru plná fotka (800 px).
    const location = url.searchParams.get('s') === 'sm' ? product.image.replace('/products/', '/products/sm/') : product.image;
    return new Response(null, { status: 302, headers: { Location: location, ...cache } });
  }

  return new Response(data as BodyInit, {
    headers: { 'Content-Type': 'image/webp', 'Content-Length': String(data.byteLength), ...cache },
  });
};
