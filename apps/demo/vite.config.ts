import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/** The client together with the server, as static files. See docs/ARCHITECTURE.md. */
export default defineConfig({
  root: path('../client'),
  // GitHub Pages serves the site from a subdirectory.
  base: './',
  resolve: { alias: { ws: path('./src/ws.ts') } },
  plugins: [
    {
      name: 'demo-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          const entry = '/src/main.ts';
          if (!html.includes(entry)) throw new Error(`index.html does not load ${entry}`);
          return html.replace(entry, '../demo/src/main.ts');
        },
      },
    },
  ],
  build: {
    outDir: path('./dist'),
    emptyOutDir: true,
    target: 'es2023',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
});
