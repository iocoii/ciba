// Il video di presentazione, 15 secondi in verticale, fatto con le schermate vere del diario d'esempio.
//   npm run pagina && node strumenti/video.ts [en|it]     → promo/ciba-<lingua>.mp4 (senza audio)
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { mp4 } from './mp4.ts';

const QUI = join(import.meta.dirname, '..');
const L = process.argv[2] === 'it' ? 'it' : 'en';
const T = {
  en: {
    sicuro: 'Are you sure?',
    app: 'Your calorie app says',
    scrivi: 'Tell any chat what you ate.',
    detto: 'tuna pasta and an apple',
    incolla: 'Paste it into Ciba.',
    onesta: 'It tells you how wrong it could be.',
    almeno: 'at least',
    massimo: 'at most',
    tira: 'Not convinced? Drag it.',
    lista: 'It even writes the shopping list.',
    fine: ['No account.', 'No ads.', 'Free.'],
    dove: 'Works in your browser and on Android',
  },
  it: {
    sicuro: 'Ma è vero?',
    app: 'La tua app dice',
    scrivi: 'Racconta il pasto alla tua chat.',
    detto: 'pasta al tonno e una mela',
    incolla: 'Incollalo in Ciba.',
    onesta: 'Ti dice di quanto può sbagliare.',
    almeno: 'almeno',
    massimo: 'al massimo',
    tira: 'Non ti convince? Spostala.',
    lista: 'E ti prepara la spesa.',
    fine: ['Niente account.', 'Niente pubblicità.', 'Gratis.'],
    dove: 'Nel browser e su Android',
  },
}[L];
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
const loc = L === 'it' ? 'it-IT' : 'en-GB';
const b = await chromium.launch({
  channel: 'chrome',
  args: [`--lang=${loc}`, '--autoplay-policy=no-user-gesture-required'],
});
const FPS = 30,
  DURATA = 15;
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.4, locale: loc });
  const g = new Date();
  g.setHours(21, 5, 0, 0);
  await p.clock.install({ time: g });
  await p.goto(`${casa}#esempio`);
  await p.locator('.fascia-esempio').waitFor();
  await p.addStyleTag({ content: '.fascia-esempio{display:none!important}' });
  const scatta = async () => {
    await p.clock.runFor(1500);
    await p.waitForTimeout(400);
    return `data:image/png;base64,${(await p.screenshot()).toString('base64')}`;
  };
  const oggi = await scatta();
  await p.locator('nav button').nth(2).click();
  const spesa = await scatta();
  await p.close();
  const font = readFileSync(
    join(QUI, 'node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2'),
  ).toString('base64');
  const svg = readFileSync(join(QUI, 'web/public/icona.svg'), 'utf8');
  const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:G;src:url(data:font/woff2;base64,${font});font-weight:400 900}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1920px;overflow:hidden;background:#2340d9;color:#fff;font-family:G;position:relative}
.s{position:absolute;inset:0;opacity:0}.c{position:absolute;left:80px;right:80px;text-align:center}
h1{font-size:112px;line-height:1.02;font-weight:760;letter-spacing:-.02em}
.tel{position:absolute;left:190px;width:700px;border-radius:80px;overflow:hidden;box-shadow:0 60px 140px #0a1350aa,0 0 0 14px #10163f}.tel img{display:block;width:700px}
.bolla{position:absolute;right:90px;top:760px;max-width:860px;padding:44px 56px;border-radius:64px 64px 16px 64px;background:#fff;color:#14152b;font-size:64px;font-weight:560}
.tasto{position:absolute;left:170px;width:740px;white-space:nowrap;height:170px;top:1180px;border-radius:85px;background:#ffc92e;color:#1a1b3a;font-size:70px;font-weight:720;display:grid;place-items:center}
.barra{position:absolute;left:90px;width:900px;top:960px;height:150px;border-radius:75px;background:#ffffff22}.barra i{position:absolute;top:0;bottom:0;left:0;border-radius:75px 0 0 75px}
.forse{background:#ffffff55}.certo{background:#fff}.mano{width:26px;margin-left:-13px;top:-26px!important;bottom:-26px!important;border-radius:13px!important;background:#ffc92e}.linea{width:12px;margin-left:-6px;top:-44px!important;bottom:-44px!important;border-radius:6px!important;background:#14152b;box-shadow:0 0 0 8px #2340d9}
.n{position:absolute;top:1190px;font-size:52px;font-weight:520;opacity:.85}.n b{display:block;font-size:104px;font-weight:760}
.dito{position:absolute;width:120px;height:120px;border-radius:60px;background:#ffffff40;border:6px solid #fff;margin:-60px 0 0 -60px}
</style>
<div class="s" id="a"><div class="c" style="top:560px;font-size:62px;opacity:.8">${T.app}</div><div class="c" id="num" style="top:660px;font-size:330px;font-weight:780;letter-spacing:-.04em;line-height:1">583</div><div class="c" style="top:1000px;font-size:80px;opacity:.8">kcal</div><div class="c" id="sic" style="top:1210px"><h1 style="color:#ffc92e">${T.sicuro}</h1></div></div>
<div class="s" id="b"><div class="c" style="top:330px"><h1>${T.scrivi}</h1></div><div class="bolla" id="bo"></div><div class="tasto" id="ta">${T.incolla}</div></div>
<div class="s" id="d"><div class="c" style="top:150px"><h1 style="font-size:96px">${T.onesta}</h1></div><div class="tel" id="t1" style="top:470px"><img src="${oggi}"></div></div>
<div class="s" id="e"><div class="c" style="top:300px;font-size:230px;font-weight:780;line-height:1" id="kc">600</div><div class="c" style="top:540px;font-size:64px;opacity:.8">kcal</div><div class="barra"><i class="forse" id="f1"></i><i class="certo" id="f2"></i><i class="mano" id="m1"></i><i class="mano" id="m2"></i><i class="linea" id="l1"></i></div><div class="n" style="left:90px">${T.almeno}<b id="n1"></b></div><div class="n" style="right:90px;text-align:right">${T.massimo}<b id="n2"></b></div><div class="dito" id="di"></div><div class="c" style="top:1510px"><h1 style="font-size:78px" id="ti">${T.tira}</h1></div></div>
<div class="s" id="g"><div class="c" style="top:150px"><h1 style="font-size:96px">${T.lista}</h1></div><div class="tel" id="t2" style="top:470px"><img src="${spesa}"></div></div>
<div class="s" id="h"><div class="c" id="lo" style="top:430px">${svg.replace('<svg', '<svg style="width:250px;border-radius:58px;box-shadow:0 0 0 6px #fff5"')}</div><div class="c" style="top:740px;font-size:190px;font-weight:780">Ciba</div>${T.fine.map((x, i) => `<div class="c fi" style="top:${1010 + i * 118}px;font-size:92px;font-weight:660">${x}</div>`).join('')}<div class="c" id="do" style="top:1500px;font-size:54px;opacity:.85">${T.dove}</div></div>
<script>
const $=i=>document.getElementById(i),q=(x,a,b)=>Math.max(0,Math.min(1,(x-a)/(b-a))),o=x=>1-Math.pow(1-x,4),io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
const detto=${JSON.stringify(T.detto)};
const scena=(id,t,a,b)=>{const e=$(id),v=o(q(t,a,a+.35))*(1-q(t,b-.22,b));e.style.opacity=v;e.style.transform='translateY('+(1-o(q(t,a,a+.5)))*70+'px)'};
window.vai=t=>{
 scena('a',t,-.4,2.5);$('num').textContent=Math.round(583*o(q(t,0,.8)));$('sic').style.opacity=o(q(t,1.05,1.4));$('sic').style.transform='scale('+(.8+.2*o(q(t,1.05,1.5)))+')';
 scena('b',t,2.4,5.3);const n=Math.round(detto.length*q(t,2.8,4));$('bo').textContent=detto.slice(0,n)||' ';$('bo').style.opacity=q(t,2.7,2.85);const k=o(q(t,4.15,4.5));$('ta').style.opacity=k;$('ta').style.transform='scale('+(.7+.3*k-.08*Math.sin(Math.PI*q(t,4.75,5)))+')';
 scena('d',t,5.2,7.9);$('t1').style.transform='translateY('+(1-o(q(t,5.2,6)))*500+'px) scale('+(1+.05*q(t,5.6,7.9))+')';
 scena('e',t,7.8,11);const ap=o(q(t,8,8.8)),dr=io(q(t,9.4,10.5)),mi=600-120*ap,ma=600+(160*ap)-90*dr,sc=850;
 $('f1').style.width=ma/sc*100+'%';$('f2').style.width=mi/sc*100+'%';$('m1').style.left=mi/sc*100+'%';$('m2').style.left=ma/sc*100+'%';$('l1').style.left=600/sc*100+'%';$('n1').textContent=Math.round(mi/10)*10;$('n2').textContent=Math.round(ma/10)*10;
 $('di').style.left=90+900*ma/sc+'px';$('di').style.top='1035px';$('di').style.opacity=q(t,9.15,9.35)*(1-q(t,10.5,10.7));$('ti').style.opacity=o(q(t,8.9,9.3));
 scena('g',t,10.9,13);$('t2').style.transform='translateY('+(1-o(q(t,10.9,11.7)))*500+'px) scale('+(1+.05*q(t,11.3,13))+')';
 scena('h',t,12.9,99);$('lo').style.transform='scale('+(.6+.4*o(q(t,12.9,13.4)))+')';document.querySelectorAll('.fi').forEach((e,i)=>{const v=o(q(t,13.25+i*.22,13.6+i*.22));e.style.opacity=v;e.style.transform='translateY('+(1-v)*40+'px)'});$('do').style.opacity=.85*q(t,14,14.3);
};</script>`;
  const N = FPS * DURATA,
    frame: Buffer[] = Array(N),
    MANI = 4;
  await Promise.all(
    Array.from({ length: MANI }, async (_, m) => {
      const s: Page = await b.newPage({ viewport: { width: 1080, height: 1920 } });
      await s.setContent(html);
      await s.evaluate(() => document.fonts.ready);
      for (let i = m; i < N; i += MANI) {
        await s.evaluate(t => (window as unknown as { vai: (t: number) => void }).vai(t), i / FPS);
        frame[i] = await s.screenshot({ type: 'jpeg', quality: 93 });
      }
      await s.close();
    }),
  );
  // Chrome sa codificare in H.264: gli si danno i fotogrammi uno per uno, e il contenitore lo scrive mp4.ts. Niente programmi in più da installare.
  const s = await b.newPage();
  await s.route('https://f.test/*', r => {
    const n = Number(new URL(r.request().url()).pathname.slice(1));
    return Number.isNaN(n) || !frame[n]
      ? r.fulfill({ contentType: 'text/html', body: '<p>' })
      : r.fulfill({ contentType: 'image/jpeg', body: frame[n] });
  });
  await s.goto('https://f.test/x');
  const x = await s.evaluate(
    async ({ n, fps }) => {
      const b64 = (u: Uint8Array) => {
        let t = '';
        for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768));
        return btoa(t);
      };
      const pezzi: { dati: string; chiave: boolean }[] = [];
      let avcC = '',
        guasto = '';
      const e = new VideoEncoder({
        output: (c, m) => {
          const u = new Uint8Array(c.byteLength);
          c.copyTo(u);
          pezzi.push({ dati: b64(u), chiave: c.type === 'key' });
          const d = m?.decoderConfig?.description;
          if (d) avcC = b64(new Uint8Array(d as ArrayBuffer));
        },
        error: z => (guasto = z.message),
      });
      e.configure({
        codec: 'avc1.640028',
        width: 1080,
        height: 1920,
        framerate: fps,
        bitrate: 8e6,
        avc: { format: 'avc' },
        latencyMode: 'realtime',
      });
      for (let i = 0; i < n && !guasto; i++) {
        const k = await createImageBitmap(await (await fetch(`/${i}`)).blob());
        const f = new VideoFrame(k, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
        e.encode(f, { keyFrame: i % (fps * 2) === 0 });
        f.close();
        k.close();
        while (e.encodeQueueSize > 8) await new Promise(si => setTimeout(si, 4));
      }
      await e.flush();
      if (guasto) throw new Error(guasto);
      return { avcC, pezzi };
    },
    { n: N, fps: FPS },
  );
  mkdirSync(join(QUI, 'promo'), { recursive: true });
  const dove = join(QUI, 'promo', `ciba-${L}.mp4`);
  const da = (t: string) => Buffer.from(t, 'base64');
  writeFileSync(
    dove,
    mp4({
      l: 1080,
      a: 1920,
      fps: FPS,
      avcC: da(x.avcC),
      pezzi: x.pezzi.map(p => ({ dati: da(p.dati), chiave: p.chiave })),
    }),
  );
  console.log(dove, `${x.pezzi.length} fotogrammi`);
} finally {
  await b.close();
  server.close();
}
