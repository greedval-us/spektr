import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { DEV_HOST, DEV_PORT } from './src/shared/runtime.js';

export default defineConfig({
  root: 'src/renderer',
  base: './',
  cacheDir: '../../.cache/vite',
  plugins: [
    vue(),
    {
      name: 'spektr-dev-csp',
      apply: 'serve',
      transformIndexHtml(html) {
        return html
          .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
          .replace("connect-src 'self'", `connect-src 'self' ws://${DEV_HOST}:${DEV_PORT}`);
      },
    },
  ],
  server: { host: DEV_HOST, port: DEV_PORT, strictPort: true },
  worker: { format: 'es' },
  build: { outDir: '../../build/renderer', emptyOutDir: true },
});
