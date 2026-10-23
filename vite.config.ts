import { defineConfig, type UserConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` emits a normal multi-file build in dist/ (used by Capacitor
// and web hosting). `npm run build:single` inlines everything into one
// index.html that runs by double-clicking it, no server needed.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: {
    target: 'es2020',
    outDir: mode === 'single' ? 'dist-single' : 'dist',
  },
  server: { port: 5191 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
}) as UserConfig);
