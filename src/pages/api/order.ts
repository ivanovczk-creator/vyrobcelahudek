import type { APIRoute } from 'astro';
import type { Product } from '../../data/products';
import { getCatalogMap } from '../../lib/catalog';
import { sendOrderEmails } from '../../lib/mail';
import { buildOrder, validateOrder } from '../../lib/order';
import { getBlockedDates, getPickupExceptions } from '../../lib/storage';
import type { PickupException } from '../../lib/pickup-exceptions';

// Běží na serveru (Netlify Function), ne při buildu.
export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const POST: APIRoute = async ({ request }) => {
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > 50_000) return json({ ok: false, errors: { _: 'Požadavek je příliš velký.' } }, 413);
    raw = JSON.parse(text);
  } catch {
    return json({ ok: false, errors: { _: 'Neplatný požadavek.' } }, 400);
  }

  // Blokované termíny a aktuální katalog (ceny + produkty přidané v administraci) se berou vždy ze serverového
  // úložiště, aby je nešlo obejít úpravou stránky – a aby objednávka nikdy nepoužila zastaralé ceny.
  let blockedDates: string[];
  let pickupExceptions: PickupException[];
  let catalog: Map<string, Product>;
  try {
    [blockedDates, pickupExceptions, catalog] = await Promise.all([getBlockedDates(), getPickupExceptions(), getCatalogMap()]);
  } catch (err) {
    console.error('[ORDER] nepodařilo se načíst blokované termíny / katalog:', err);
    return json({ ok: false, errors: { _: 'Objednávku se teď nepodařilo ověřit. Zkuste to prosím za chvíli.' } }, 503);
  }

  const result = validateOrder(raw, catalog, blockedDates, pickupExceptions);
  if (!result.ok) return json({ ok: false, errors: result.errors }, 400);

  const order = buildOrder(result.data, catalog);

  // Záloha (záznam): objednávka je vždy v logu funkce (Netlify → Logs → Functions).
  console.log('[ORDER]', JSON.stringify(order));

  // Volitelné e-maily (viz src/lib/mail.ts). Chyba e-mailu nesmí zrušit objednávku.
  try {
    await sendOrderEmails(order);
  } catch (err) {
    console.error('[ORDER] e-mail se nepodařilo odeslat:', err);
  }

  return json({ ok: true, order });
};

export const ALL: APIRoute = () => json({ ok: false, errors: { _: 'Metoda není povolena.' } }, 405);
