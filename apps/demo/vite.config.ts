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
        handler(html, { path }) {
          const entry = path === '/plan.html' ? 'plan.ts' : 'main.ts';
          if (!html.includes(`/src/${entry}`)) throw new Error(`${path} does not load ${entry}`);
          return html.replace(`/src/${entry}`, `../demo/src/${entry}`);
        },
      },
    },
  ],
  build: {
    rolldownOptions: { input: [path('../client/index.html'), path('../client/plan.html')] },
    outDir: path('./dist'),
    emptyOutDir: true,
    target: 'es2023',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
});
