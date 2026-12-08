// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import netlify from '@astrojs/netlify';
import sitemap from '@astrojs/sitemap';

const SITE = 'https://vyrobcelahudek.cz';

// Úvodní stránka a stránky kategorií se vykreslují na serveru (aktuální ceny z administrace),
// proto je do sitemapy přidáváme ručně. Slugy odpovídají `src/data/products.ts`.
const dynamicPages = [
  '/',
  // hlavní kategorie
  'studena-kuchyne',
  'cukrarna',
  'pekarna',
  // podkategorie
  'chlebicky',
  'mini-chlebicky',
  'oblozene-misy',
  'pomazanky-a-salaty',
  'bagety',
  'pochoutky',
  'zakusky',
  'dorty',
  'mini-zakusky',
  'pekarske-vyrobky',
].map((p) => (p === '/' ? `${SITE}/` : `${SITE}/kategorie/${p}/`));
// Přehled složení a alergenů se čte z administrace (SSR), proto je v sitemapě ručně.
dynamicPages.push(`${SITE}/slozeni-a-alergeny/`);

// https://astro.build/config
export default defineConfig({
  site: SITE,

  integrations: [
    sitemap({
      customPages: dynamicPages,
      // Košík se neindexuje, proto ho ve sitemapě nechceme.
      filter: (page) => {
        const path = new URL(page).pathname;
        return !path.startsWith('/kosik') && !path.startsWith('/admin') && !path.startsWith('/api');
      },
    }),
  ],

  vite: {
    plugins: [tailwindcss()],
  },

  adapter: netlify({
    // Projekt nepoužívá Edge Functions; jejich emulace (Deno) v `astro dev` zbytečně padala.
    devFeatures: { environmentVariables: false, images: true, edgeFunctions: false },
  }),
});
