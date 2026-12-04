import type { APIRoute } from 'astro';
import { getCatalog } from '../../lib/catalog';

export const prerender = false;

/** Veřejný aktuální katalog (ceny + produkty přidané v administraci) pro košík v prohlížeči. */
export const GET: APIRoute = async () => {
  try {
    const products = await getCatalog();
    return new Response(JSON.stringify({ products }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('[catalog] načtení selhalo:', err);
    return new Response(JSON.stringify({ error: 'Katalog se nepodařilo načíst.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
};
