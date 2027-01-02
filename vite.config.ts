/// <reference types="vitest/config" />
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { enZM } from './src/copy/locales/en-ZM';
import { withoutAddress, writeHead } from './src/lib/pageHead';
import { PUBLIC_PAGES } from './server/lib/publicPages';
import { firstScreen } from './src/lib/firstScreen';

/** Every public page answers with its own title and description, even to readers that run no scripts (PDR-0060). */
const pageHeads = () => ({
  name: 'levav-page-heads',
  apply: 'build' as const,
  writeBundle(_options: unknown, bundle: Record<string, { type: string; fileName: string; facadeModuleId?: string | null; imports?: string[] }>) {
    const files = Object.values(bundle);
    /** The page's own file and what it needs, so the phone asks for them at once, not after the app has started. */
    const scripts = (page: string) => {
      const chunk = files.find((file) => file.type === 'chunk' && file.facadeModuleId?.endsWith(`/src/pages/${page}.tsx`));
      return chunk ? [chunk.fileName, ...(chunk.imports ?? [])] : [];
    };
    const link = (file: string, kind: string) => `<link rel="${kind}" crossorigin href="/${file}"${kind === 'preload' ? ' as="font" type="font/woff2"' : ''}>`;
    const fonts = files.filter((file) => /inter(?:-tight)?-latin-(?!ext)[\w-]+\.woff2$/.test(file.fileName)).map((file) => link(file.fileName, 'preload'));
    const built = readFileSync('dist/index.html', 'utf8');
    if (fonts.length !== 2 || !built.includes('%NOSCRIPT%') || !built.includes('<div id="root"></div>')) throw new Error('The page shell changed: check vite.config.ts');
    const shell = built.replace('%NOSCRIPT%', enZM['page.noscript']).replace('</title>', `</title>\n    ${fonts.join('\n    ')}`).replace('<div id="root"></div>', `<div id="root">${firstScreen(null)}</div>`);
    // Every other page starts from this one. It names no address, so no page claims to be the home page.
    writeFileSync('dist/app.html', withoutAddress(writeHead(shell, { title: enZM['seo.home.title'], description: enZM['seo.home.description'], path: '/', index: true })));
    // Sign-in fills the screen and has no header, so its first screen is empty.
    writeFileSync('dist/auth.html', readFileSync('dist/app.html', 'utf8').replace(firstScreen(null), ''));
    // Most people arrive on a job from a shared link, so a job's page asks for its own file at once too.
    const job = scripts('JobDetail').filter((file) => !shell.includes(`/${file}`)).map((file) => link(file, 'modulepreload'));
    writeFileSync('dist/job.html', readFileSync('dist/app.html', 'utf8').replace('</head>', `  ${job.join('\n    ')}\n  </head>`));
    for (const [route, page] of Object.entries(PUBLIC_PAGES)) {
      const html = writeHead(shell, { title: enZM[`seo.${page}.title`], description: enZM[`seo.${page}.description`], path: route, index: true });
      const component = { home: 'Home', jobs: 'Opportunities', alerts: 'JobAlerts', employers: 'Employers', about: 'About', ai: 'HowWeUseAi', contact: 'Contact', privacy: 'Privacy', terms: 'Terms' }[page];
      const early = scripts(component).filter((file) => !html.includes(`/${file}`)).map((file) => link(file, 'modulepreload'));
      if (scripts(component).length === 0) throw new Error(`No file for the page ${route}`);
      if (route !== '/') mkdirSync(`dist${route}`, { recursive: true });
      writeFileSync(route === '/' ? 'dist/index.html' : `dist${route}/index.html`, html.replace('</head>', `  ${early.join('\n    ')}\n  </head>`).replace(firstScreen(null), firstScreen(page === 'home' ? { lead: enZM['landing.hero.lead'], body: enZM['landing.hero.body'] } : null)));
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
    rollupOptions: {
      output: {
        // Parts that rarely change keep their name between releases, so a phone downloads them once.
        manualChunks(id) {
          if (/node_modules\/(?:react|react-dom|react-router|scheduler|cookie|set-cookie-parser)\//.test(id)) return 'react';
          if (/node_modules\/(?:@tanstack|@trpc|superjson|copy-anything|is-what)\//.test(id)) return 'data';
          if (id.includes('/src/copy/')) return 'words';
          return undefined;
        },
      },
    },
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
