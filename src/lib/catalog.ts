import { products as defaultProducts, type Product } from '../data/products';
import { mergeCatalog, normalizeOverrides, type CatalogOverrides } from './catalog-core';
import { getJSON, listKeys, setJSON } from './storage';

/**
 * Serverový katalog: výchozí produkty + ceny a nové produkty z administrace (Netlify Blobs, store `shop-config`).
 * Čte se při každém požadavku, takže změna z /admin je vidět okamžitě bez nového buildu.
 */
const KEY = 'catalog';

export async function getOverrides(): Promise<CatalogOverrides> {
  const raw = await getJSON<unknown>('shop-config', KEY);
  const overrides = normalizeOverrides(raw);
  // Jednorázová migrace: záznam vzniklý před zavedením `photos` ještě neví, které fotky admin nahrál.
  // Doplní se z úložiště fotek (verze 1), aby web dál ukazoval nahrané fotky i s dlouhou cache.
  const hasPhotos = !!raw && typeof raw === 'object' && 'photos' in raw;
  if (!hasPhotos) {
    try {
      for (const id of await listKeys('product-images')) overrides.photos[id] = 1;
      await saveOverrides(overrides);
    } catch (err) {
      console.error('[catalog] migrace fotek selhala:', err);
    }
  }
  return overrides;
}

export async function saveOverrides(overrides: CatalogOverrides): Promise<void> {
  await setJSON('shop-config', KEY, overrides);
}

/** Přísná varianta (objednávky): chyba úložiště se nemaskuje, aby se nikdy nepočítalo se zastaralými cenami. */
export async function getCatalog(): Promise<Product[]> {
  return mergeCatalog(await getOverrides());
}

/** Katalog jako mapa id → produkt. */
export async function getCatalogMap(): Promise<Map<string, Product>> {
  return new Map((await getCatalog()).map((p) => [p.id, p]));
}

/** Tolerantní varianta (veřejné stránky): při selhání úložiště se zobrazí výchozí katalog, stránka nespadne. */
export async function getCatalogSafe(): Promise<Product[]> {
  try {
    return await getCatalog();
  } catch (err) {
    console.error('[catalog] načtení katalogu z úložiště selhalo, používám výchozí:', err);
    return [...defaultProducts];
  }
}
