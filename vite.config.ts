import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { lingue } from './strumenti/lingue.ts';

/** «vite build --mode vetrina»: la versione che si apre da un link, senza server. Ha l'anteprima per chi la condivide e funziona senza rete. */
const vetrina = (dove: string): Plugin => ({
  name: 'vetrina',
  transformIndexHtml: () => {
    const titolo = 'Ciba, a free food diary that works with any AI';
    const dice =
      'Tell your AI chat what you ate and paste the answer. No ads, no subscription, no account: your data stays on your device.';
    const meta = (attrs: Record<string, string>) => ({ tag: 'meta', attrs, injectTo: 'head' as const });
    return [
      meta({ name: 'description', content: dice }),
      meta({ property: 'og:title', content: titolo }),
      meta({ property: 'og:description', content: dice }),
      meta({ property: 'og:type', content: 'website' }),
      ...(dove
        ? [meta({ property: 'og:url', content: dove }), meta({ property: 'og:image', content: `${dove}anteprima.png` })]
        : []),
      meta({ name: 'twitter:card', content: 'summary_large_image' }),
    ];
  },
  closeBundle: () => {
    copyFileSync('docs/anteprima.png', 'dist-web/anteprima.png');
    const file = ['./', './app.webmanifest', './icona.svg', './icona-192.png'].concat(
      readdirSync('dist-web/assets').map(f => `./assets/${f}`),
    );
    const sw = readFileSync('web/sw.js', 'utf8').replace('__FILE__', JSON.stringify(file));
    writeFileSync('dist-web/sw.js', sw.replace('__VERSIONE__', String(Date.now())));
  },
});

/** «utente/nome» su GitHub, solo quando si prepara un rilascio: serve ai link alle versioni nuove. */
const progetto = JSON.parse(readFileSync('progetto.json', 'utf8')) as { repository: string; donazioni: string };
const repo = process.env.CIBA_REPO || progetto.repository;
const pagina = repo && `https://${repo.split('/')[0].toLowerCase()}.github.io/${repo.split('/')[1]}/`;
const versione = JSON.parse(readFileSync('package.json', 'utf8')).version as string;

export default defineConfig(({ mode }) => {
  const link = mode === 'vetrina';
  return {
    root: 'web',
    base: './',
    plugins: [lingue(), react(), ...(link ? [vetrina(pagina)] : [])],
    define: {
      ...(link ? { 'import.meta.env.VITE_SOLO_WEB': '"1"' } : {}),
      'import.meta.env.VITE_REPO': JSON.stringify(repo),
      'import.meta.env.VITE_DONAZIONI': JSON.stringify(progetto.donazioni),
      'import.meta.env.VITE_VERSIONE': JSON.stringify(versione),
    },
    build: {
      outDir: link ? '../dist-web' : '../dist',
      emptyOutDir: true,
      target: link ? ['chrome111', 'safari16.4', 'firefox121'] : 'chrome111',
      chunkSizeWarningLimit: 900,
    },
    server: { port: 5199, strictPort: true, fs: { allow: ['..'] }, proxy: { '/api': 'http://127.0.0.1:8096' } },
  };
});
