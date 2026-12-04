// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import netlify from '@astrojs/netlify';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://vyrobcelahudek.cz',

  integrations: [
    sitemap({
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
