import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createPrivateSongsVitePlugin } from './src/data/privatePlugin';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const privateSongsDir = path.resolve(__dirname, '../private-songs');

export default defineConfig({
  base: './',
  plugins: [createPrivateSongsVitePlugin(privateSongsDir)],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
