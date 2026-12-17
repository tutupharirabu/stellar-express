// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

// Static site (Astro's default output). Fonts are downloaded at build time and
// served from this site, so no request goes to Google Fonts at runtime.
export default defineConfig({
  fonts: [
    {
      name: 'Spectral',
      cssVariable: '--font-display',
      provider: fontProviders.google(),
      weights: [300, 400],
      styles: ['normal', 'italic'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['Georgia', 'serif'],
    },
    {
      name: 'IBM Plex Mono',
      cssVariable: '--font-mono',
      provider: fontProviders.google(),
      weights: [400, 500],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['ui-monospace', 'monospace'],
    },
  ],
});
