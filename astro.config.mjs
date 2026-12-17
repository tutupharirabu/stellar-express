// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

// Static site (Astro's default output). Fonts are downloaded at build time and
// served from this site, so no request goes to Google Fonts at runtime.
export default defineConfig({
  fonts: [
    {
      name: 'Familjen Grotesk',
      cssVariable: '--font-display',
      provider: fontProviders.google(),
      weights: [400, 500, 600],
      styles: ['normal', 'italic'],
      subsets: ['latin'],
      fallbacks: ['Helvetica Neue', 'Arial', 'sans-serif'],
    },
  ],
});
