/**
 * Bezpečnostní HTTP hlavičky.
 *
 * Pro statické soubory je nastavuje netlify.toml ([[headers]] for = "/*"), pro dynamické odpovědi
 * (SSR stránky, /api, /admin) a pro `astro dev` je přidává src/middleware.ts z tohoto souboru.
 * ⚠️ Hodnoty udržujte v obou místech stejné.
 *
 * CSP: web nepoužívá žádné externí skripty ani fonty (systémové písmo), jediný externí obsah je
 * volitelná mapa Google (iframe po kliknutí na /kontakt). 'unsafe-inline' je potřeba pro inline
 * skripty/styly, které Astro a Tailwind generují. QR kód (data: URI / canvas) a náhled fotky
 * v administraci (blob:) jsou povoleny přes img-src.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  'frame-src https://www.google.com https://maps.google.com https://www.google.cz',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

export const securityHeaders: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
};
