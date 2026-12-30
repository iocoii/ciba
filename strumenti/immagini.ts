// Rifà le immagini della pagina pubblica: icone, schermate e anteprima per i link. Prima serve «npm run pagina».
// Usa il diario d'esempio, quindi non può contenere dati veri.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const QUI = join(import.meta.dirname, '..');
const TIPI: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const server = createServer((q, r) => {
  const f = join(QUI, 'dist-web', q.url === '/' ? 'index.html' : new URL(q.url!, 'http://x').pathname);
  if (!existsSync(f)) return void r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TIPI[extname(f)] ?? 'application/json' }).end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise(si => server.once('listening', si));
const casa = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--lang=en-GB'],
  env: { ...process.env, LANGUAGE: 'en_GB', LC_ALL: 'en_GB.UTF-8' },
});
try {
  const svg = readFileSync(join(QUI, 'web/public/icona.svg'), 'utf8').replace('rx="26" ', '');
  for (const l of [192, 512]) {
    const p = await b.newPage({ viewport: { width: l, height: l } });
    await p.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`);
    await p.screenshot({ path: join(QUI, `web/public/icona-${l}.png`) });
    await p.close();
  }
  if (!process.argv.includes('--icone')) {
    const p = await b.newPage({
      viewport: { width: 390, height: 800 },
      deviceScaleFactor: 2,
      locale: 'en-GB',
      colorScheme: 'light',
    });
    // Un'ora fissa: di mattina il diario di oggi sarebbe vuoto.
    const g = new Date();
    g.setHours(21, 5, 0, 0);
    await p.clock.install({ time: g });
    await p.goto(`${casa}#esempio`);
    await p.locator('.fascia-esempio').waitFor();
    await p.addStyleTag({ content: '.fascia-esempio{display:none!important}' });
    const foto: string[] = [];
    const scatta = async () => {
      await p.clock.runFor(1500);
      await p.waitForTimeout(400);
      foto.push((await p.screenshot()).toString('base64'));
    };
    await scatta();
    await p.locator('[data-id*="-cena"]').first().click();
    await scatta();
    await p.keyboard.press('Escape');
    await p.clock.runFor(800);
    await p.locator('nav button').nth(3).click();
    await scatta();
    // Il diario si fotografa dopo pranzo: così il giorno di oggi è pieno a metà e si capisce che cosa vuol dire il colore.
    g.setHours(14, 5, 0, 0);
    const d = await b.newPage({
      viewport: { width: 390, height: 800 },
      deviceScaleFactor: 2,
      locale: 'en-GB',
      colorScheme: 'light',
    });
    await d.clock.install({ time: g });
    await d.goto(`${casa}#esempio`);
    await d.locator('.fascia-esempio').waitFor();
    await d.addStyleTag({ content: '.fascia-esempio{display:none!important}' });
    await d.clock.runFor(800);
    await d.locator('nav button').nth(1).click();
    await d.clock.runFor(1500);
    await d.waitForTimeout(400);
    foto.push((await d.screenshot()).toString('base64'));
    const img = (i: number) => `<img src="data:image/png;base64,${foto[i]}">`;
    const font = readFileSync(
      join(QUI, 'node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2'),
    ).toString('base64');
    const stile = `<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${font});font-weight:400 900}*{box-sizing:border-box}body{margin:0;font-family:G;background:#2340D9;color:#fff}img{border-radius:26px;display:block}</style>`;
    const q = await b.newPage({ viewport: { width: 1600, height: 818 } });
    await q.setContent(
      `${stile}<div style="display:flex;gap:32px;padding:48px;height:818px;background:#e6e9f6;overflow:hidden">${foto.map((_, i) => img(i).replace('<img', '<img style="width:352px;height:722px"')).join('')}</div>`,
    );
    await q.screenshot({ path: join(QUI, 'docs/schermate.png') });
    await q.setViewportSize({ width: 1280, height: 640 });
    await q.setContent(
      `${stile}<div style="position:relative;height:640px;overflow:hidden"><div style="position:absolute;left:72px;top:104px;width:590px">${svg.replace('<svg', '<svg style="width:84px;border-radius:20px;border:2px solid #fff5"')}<h1 style="font-size:76px;line-height:1;margin:34px 0 26px;font-weight:700">Write it.<br>Ciba does the maths.</h1><p style="font-size:29px;line-height:1.35;margin:0;font-weight:450">A food diary with no account.<br>Your data stays on your device.</p></div>${img(0).replace('<img', '<img style="position:absolute;width:320px;left:690px;top:70px;border:2px solid #ffffff55"')}${img(1).replace('<img', '<img style="position:absolute;width:320px;left:930px;top:130px;box-shadow:0 20px 60px #0007"')}</div>`,
    );
    await q.screenshot({ path: join(QUI, 'docs/anteprima.png') });
  }
} finally {
  await b.close();
  server.close();
}
