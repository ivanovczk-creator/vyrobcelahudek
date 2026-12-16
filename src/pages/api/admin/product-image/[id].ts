import type { APIRoute } from 'astro';
import { productById } from '../../../../data/products';
import { json, requireAdmin } from '../../../../lib/auth';
import { getCatalogMap, getOverrides, saveOverrides } from '../../../../lib/catalog';
import { remove, setBinary } from '../../../../lib/storage';

export const prerender = false;

/** Fotku lze nahrát jen k existujícímu produktu (vestavěnému i přidanému v administraci). */
async function knownProduct(id: string) {
  return productById.has(id) || (await getCatalogMap()).has(id);
}

const MAX_BYTES = 2 * 1024 * 1024; // 800 px WebP má řádově desítky kB; 2 MB je velká rezerva

/** WebP soubor začíná "RIFF" <4 bajty délky> "WEBP". */
function isWebp(b: Uint8Array) {
  const at = (o: number, s: string) => [...s].every((c, i) => b[o + i] === c.charCodeAt(0));
  return b.length > 12 && at(0, 'RIFF') && at(8, 'WEBP');
}

/** Nahraje novou fotku produktu (tělo = WebP, Content-Type: image/webp). */
export const POST: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const id = ctx.params.id ?? '';
  if (!(await knownProduct(id))) return json({ ok: false, error: 'Neznámý produkt.' }, 404);

  const declared = Number(ctx.request.headers.get('content-length') ?? 0);
  if (declared > MAX_BYTES) return json({ ok: false, error: 'Soubor je příliš velký.' }, 413);

  const data = new Uint8Array(await ctx.request.arrayBuffer());
  if (data.byteLength > MAX_BYTES) return json({ ok: false, error: 'Soubor je příliš velký.' }, 413);
  if (!isWebp(data)) return json({ ok: false, error: 'Očekává se obrázek ve formátu WebP.' }, 415);

  await setBinary('product-images', id, data);
  // Čas nahrání = verze fotky v URL (nová fotka → nová adresa → obejde dlouhou cache).
  const overrides = await getOverrides();
  overrides.photos[id] = Date.now();
  await saveOverrides(overrides);
  return json({ ok: true });
};

/** „Vrátit původní“ – smaže nahranou fotku, web se vrátí ke statickému souboru. */
export const DELETE: APIRoute = async (ctx) => {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const id = ctx.params.id ?? '';
  if (!(await knownProduct(id))) return json({ ok: false, error: 'Neznámý produkt.' }, 404);

  await remove('product-images', id);
  const overrides = await getOverrides();
  if (overrides.photos[id]) {
    delete overrides.photos[id];
    await saveOverrides(overrides);
  }
  return json({ ok: true });
};
