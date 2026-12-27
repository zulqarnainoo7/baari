import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';

/** GitHub Pages knows only real files. It answers every other address with 404.html. */
function pagesFallback(): Plugin {
  let outDir = '';
  return {
    name: 'pages-fallback',
    apply: 'build',
    configResolved: (config) => void (outDir = resolve(config.root, config.build.outDir)),
    closeBundle: () => copyFileSync(`${outDir}/index.html`, `${outDir}/404.html`),
  };
}

export default defineConfig(({ mode }) => ({
  base: process.env.PAGES_BASE_PATH ?? '/',
  plugins: [vue(), tailwind(), ...(mode === 'demo' ? [pagesFallback()] : [])],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    // three.js is large, but only the home page loads it, and only after the text is visible.
    chunkSizeWarningLimit: 800,
  },
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4100' },
  },
}));
