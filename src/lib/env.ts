/** Proměnná prostředí: na Netlify z `process.env`, lokálně (astro dev) ze souboru `.env`. */
export const env = (key: string): string | undefined =>
  (typeof process !== 'undefined' ? process.env?.[key] : undefined) ??
  (import.meta.env as Record<string, string | undefined>)[key];
