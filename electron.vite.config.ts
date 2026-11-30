import { defineConfig } from 'electron-vite';
import { resolve } from 'node:path';

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: {
          index: resolve(process.cwd(), 'app/main/index.ts'),
        },
      },
    },
  },
  preload: {
    build: {
      rollupOptions: {
        input: {
          index: resolve(process.cwd(), 'app/preload/index.ts'),
        },
      },
    },
  },
  renderer: {
    root: resolve(process.cwd(), 'app/renderer'),
    server: {
      headers: {
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws://localhost:* ws://127.0.0.1:* http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'none';",
      },
    },
    build: {
      rollupOptions: {
        input: resolve(process.cwd(), 'app/renderer/index.html'),
      },
    },
  },
});