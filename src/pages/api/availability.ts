import type { APIRoute } from 'astro';
import { orderConfig } from '../../config/site';
import { getBlockedDates, getPickupExceptions } from '../../lib/storage';

export const prerender = false;

/** Veřejný seznam zablokovaných termínů (z administrace + případně pevně v konfiguraci). */
export const GET: APIRoute = async () => {
  try {
    const [stored, pickupExceptions] = await Promise.all([getBlockedDates(), getPickupExceptions()]);
    const blockedDates = [...new Set([...orderConfig.blockedDates, ...stored])].sort();
    return new Response(JSON.stringify({ blockedDates, pickupExceptions }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('[availability] načtení selhalo:', err);
    return new Response(JSON.stringify({ blockedDates: [], pickupExceptions: [], error: true }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
};
