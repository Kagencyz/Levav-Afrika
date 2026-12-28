/// <reference types="vitest/config" />
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { enZM } from './src/copy/locales/en-ZM';
import { withoutAddress, writeHead } from './src/lib/pageHead';
import { PUBLIC_PAGES } from './server/lib/publicPages';

/** Every public page answers with its own title and description, even to readers that run no scripts (PDR-0060). */
const pageHeads = () => ({
  name: 'levav-page-heads',
  apply: 'build' as const,
  closeBundle() {
    const shell = readFileSync('dist/index.html', 'utf8');
    // Every other page starts from this one. It names no address, so no page claims to be the home page.
    writeFileSync('dist/app.html', withoutAddress(writeHead(shell, { title: enZM['seo.home.title'], description: enZM['seo.home.description'], path: '/', index: true })));
    for (const [route, page] of Object.entries(PUBLIC_PAGES)) {
      const html = writeHead(shell, { title: enZM[`seo.${page}.title`], description: enZM[`seo.${page}.description`], path: route, index: true });
      if (route !== '/') mkdirSync(`dist${route}`, { recursive: true });
      writeFileSync(route === '/' ? 'dist/index.html' : `dist${route}/index.html`, html);
    }
  },
});

export default defineConfig({
  plugins: [react(), pageHeads()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@db': path.resolve(__dirname, './db'),
      '@api': path.resolve(__dirname, './server'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  test: {
    environment: 'node',
    include: ['server/**/*.test.ts', 'db/**/*.test.ts', 'src/**/*.test.ts'],
    // Server modules validate env at import time; give tests a valid shape.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://test:test@localhost:5432/test',
      CORS_ORIGIN: 'http://localhost:5173',
      JWT_SECRET: 'vitest-only-secret-not-used-anywhere-real',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_vitest-only',
    },
  },
});
