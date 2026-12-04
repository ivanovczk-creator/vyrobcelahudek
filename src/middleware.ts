import { defineMiddleware } from 'astro:middleware';
import { securityHeaders } from './config/security';

/** Přidá bezpečnostní hlavičky ke všem odpovědím vykreslovaným na serveru (SSR, /api, /admin, dev). */
export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next();
  try {
    for (const [name, value] of Object.entries(securityHeaders)) {
      if (!response.headers.has(name)) response.headers.set(name, value);
    }
    return response;
  } catch {
    // Neměnné hlavičky (např. Response.redirect) – vytvoříme kopii.
    const copy = new Response(response.body, response);
    for (const [name, value] of Object.entries(securityHeaders)) {
      if (!copy.headers.has(name)) copy.headers.set(name, value);
    }
    return copy;
  }
});
