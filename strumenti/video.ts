// Il video di presentazione, 38 secondi in verticale, fatto con le schermate vere del diario d'esempio.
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
    forse: 'It could be',
    o: 'or',
    dice: ['Most apps won’t say.', 'Ciba does.'],
    scrivi: 'Tell your chat what you ate.',
    incolla: 'Paste it into Ciba',
    detto: 'tuna pasta and an apple',
    chi: 'An AI estimates it. You pick which.',
    chat: ['The chat you already use', 'Copy the question, paste the answer back. No key needed.'],
    oppure: 'or',
    api: ['Your own API key', 'The estimate happens inside Ciba.'],
    onesta: 'It tells you how wrong it could be.',
    almeno: 'at least',
    massimo: 'at most',
    tira: 'Not convinced? Drag it.',
    grafici: 'Then look at the whole picture.',
    band: 'Sleep and heart rate, if you wear a watch.',
    fine: ['No account.', 'No ads.', 'Free.'],
    dove: 'Works in your browser and on Android',
  },
  it: {
    sicuro: 'Ma è vero?',
    app: 'La tua app dice',
    forse: 'Potrebbero essere',
    o: 'o',
    dice: ['Di solito non te lo dicono.', 'Ciba sì.'],
    scrivi: 'Racconta il pasto alla tua chat.',
    incolla: 'Incollalo in Ciba',
    detto: 'pasta al tonno e una mela',
    chi: 'La stima la fa un’IA. Scegli tu quale.',
    chat: ['La chat che usi già', 'Copi la domanda, incolli la risposta. Senza chiavi.'],
    oppure: 'oppure',
    api: ['Una tua chiave API', 'La stima si fa dentro Ciba.'],
    onesta: 'Ti dice di quanto può sbagliare.',
    almeno: 'almeno',
    massimo: 'al massimo',
    tira: 'Non ti convince? Spostala.',
    grafici: 'Poi guarda tutto insieme.',
    band: 'Sonno e battito, se hai un orologio.',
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
  DURATA = 38;
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.6, locale: loc });
  const g = new Date();
  g.setHours(21, 5, 0, 0);
  await p.clock.install({ time: g });
  // Il diario d'esempio non ha un orologio: qui gli si aggiungono notti e battiti inventati, solo per il video.
  await p.addInitScript(() => {
    const vero = IDBObjectStore.prototype.put;
    let fatto = false;
    const caso = (n: number) => Math.abs(Math.sin(n * 91.7 + 3.1) * 43758.5) % 1;
    IDBObjectStore.prototype.put = function (v: unknown, k?: IDBValidKey) {
      if (!fatto && this.name === 'righe') {
        fatto = true;
        for (let i = 0; i < 30; i++) {
          const g = new Date();
          g.setDate(g.getDate() - i);
          const giorno = `${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, '0')}-${String(g.getDate()).padStart(2, '0')}`;
          const fasi: [string, number][] = [];
          for (let c = 0; c < 5; c++)
            fasi.push(
              ['l', 24 + Math.round(26 * caso(i * 9 + c))],
              ['p', Math.round((34 - c * 6) * (0.6 + 0.6 * caso(i * 5 + c)))],
              ['l', 12 + Math.round(12 * caso(i + c * 3))],
              ['r', 8 + c * 6 + Math.round(8 * caso(i * 3 + c))],
            );
          fasi.splice(9, 0, ['s', 4 + Math.round(9 * caso(i * 2))]);
          const di = (f: string) => fasi.filter(x => x[0] === f).reduce((s, x) => s + x[1], 0);
          const da = 23 * 60 + Math.round((caso(i * 4) - 0.3) * 90),
            sonno = di('l') + di('p') + di('r');
          const ora = (m: number) =>
            `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
          const battito = Array.from({ length: 24 }, (_, h) =>
            Math.round((h < 7 ? 54 : h > 21 ? 64 : 74) + 9 * caso(i * 24 + h) + (h === 18 && i % 2 ? 48 : 0)),
          );
          const id = giorno;
          const d = {
            passi: 5200 + Math.round(6500 * caso(i * 6)),
            kcal: 240 + Math.round(330 * caso(i * 6)),
            battito_riposo: 54 + Math.round(5 * caso(i)),
            battito_ore: battito,
            sonno_min: sonno,
            sonno_da: ora(da),
            sonno_a: ora(da + sonno),
            sonno_profondo_min: di('p'),
            sonno_rem_min: di('r'),
            sonno_leggero_min: di('l'),
            fasi: fasi.map(x => x.join('')).join(''),
            ore: 24,
          };
          vero.call(this, { t: 'band', id, agg: Date.now() - 1000, d }, `band/${id}`);
        }
      }
      return vero.call(this, v, k);
    };
  });
  await p.goto(`${casa}#esempio`);
  await p.locator('.fascia-esempio').waitFor();
  await p.addStyleTag({ content: '.fascia-esempio{display:none!important}' });
  const scatta = async () => {
    await p.clock.runFor(1500);
    await p.waitForTimeout(400);
    return `data:image/png;base64,${(await p.screenshot()).toString('base64')}`;
  };
  const oggi = await scatta();
  // I grafici sono i veri riquadri della pagina Andamento, fotografati uno per uno.
  await p.setViewportSize({ width: 390, height: 3600 });
  await p.locator('nav button').nth(-2).click();
  const foto = async (l: ReturnType<Page['locator']>) =>
    `data:image/png;base64,${(await l.screenshot()).toString('base64')}`;
  const sezione = async (i: number) => {
    await p.locator('.sezioni button').nth(i).click();
    await p.clock.runFor(4000);
    await p.waitForTimeout(900);
  };
  const quale = (k: number) => foto(p.locator('.griglia-g > *').nth(k));
  await sezione(0);
  const energia = await quale(3);
  await sezione(1);
  const mappa = await quale(0),
    macro = await quale(1),
    nuvola = await quale(2),
    trama = await quale(5);
  await sezione(2);
  const orologio = await quale(0),
    orari = await quale(1);
  await sezione(3);
  const circolo = await quale(2);
  await sezione(4);
  const notti = await foto(p.locator('.griglia-g .t-notte').first()),
    battito = await foto(p.locator('.griglia-g .t-cuore').last());
  const mazzo = [mappa, macro, orologio, nuvola, trama, circolo, orari, notti, battito];
  const muro = [
    [macro, orologio, battito, mappa],
    [notti, nuvola, energia, trama],
    [orari, trama, circolo, macro],
  ];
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
.via{position:absolute;left:80px;width:920px;padding:52px 60px 56px;border-radius:64px;background:#fff;color:#14152b}.via b{display:block;font-size:72px;line-height:1.08;font-weight:740;letter-spacing:-.01em}.via span{display:block;margin-top:18px;font-size:50px;line-height:1.24;font-weight:460;color:#4a4c66}.via.due{background:#ffc92e}.via.due span{color:#4d3f12}
.carta{position:absolute;left:70px;width:940px;top:1000px;border-radius:72px;box-shadow:0 50px 120px #0a135099;opacity:0}
#muro{position:absolute;inset:-260px -240px;display:flex;gap:36px;transform-origin:50% 50%}#muro div{flex:1;display:flex;flex-direction:column;gap:36px}#muro img{width:100%;border-radius:40px;display:block}
</style>
<div class="s" id="a"><div class="c" style="top:560px;font-size:62px;opacity:.8">${T.app}</div><div class="c" id="num" style="top:660px;font-size:330px;font-weight:780;letter-spacing:-.04em;line-height:1">583</div><div class="c" style="top:1000px;font-size:80px;opacity:.8">kcal</div><div class="c" id="sic" style="top:1210px"><h1 style="color:#ffc92e">${T.sicuro}</h1></div></div>
<div class="s" id="k"><div class="c" style="top:330px;font-size:78px;font-weight:560">${T.forse}</div><div class="c" id="k1" style="top:440px;font-size:300px;font-weight:780;letter-spacing:-.04em;line-height:1">480</div><div class="c" id="ko" style="top:775px;font-size:78px;font-weight:560">${T.o}</div><div class="c" id="k2" style="top:880px;font-size:300px;font-weight:780;letter-spacing:-.04em;line-height:1;color:#ffc92e">760</div><div class="c" id="k3" style="top:1330px;font-size:78px;font-weight:560;opacity:0">${T.dice[0]}</div><div class="c" id="k4" style="top:1440px"><h1 style="font-size:130px">${T.dice[1]}</h1></div></div>
<div class="s" id="b"><div class="c" style="top:330px"><h1>${T.scrivi}</h1></div><div class="bolla" id="bo"></div><div class="tasto" id="ta">${T.incolla}</div></div>
<div class="s" id="c"><div class="c" style="top:260px"><h1 style="font-size:100px">${T.chi}</h1></div><div class="via" id="v1" style="top:640px"><b>${T.chat[0]}</b><span>${T.chat[1]}</span></div><div class="c" id="op" style="top:1010px;font-size:60px">${T.oppure}</div><div class="via due" id="v2" style="top:1130px"><b>${T.api[0]}</b><span>${T.api[1]}</span></div></div>
<div class="s" id="d"><div class="c" style="top:150px"><h1 style="font-size:96px">${T.onesta}</h1></div><div class="tel" id="t1" style="top:470px"><img src="${oggi}"></div></div>
<div class="s" id="e"><div class="c" style="top:300px;font-size:230px;font-weight:780;line-height:1" id="kc">583</div><div class="c" style="top:540px;font-size:64px;opacity:.8">kcal</div><div class="barra"><i class="forse" id="f1"></i><i class="certo" id="f2"></i><i class="mano" id="m1"></i><i class="mano" id="m2"></i><i class="linea" id="l1"></i></div><div class="n" style="left:90px">${T.almeno}<b id="n1"></b></div><div class="n" style="right:90px;text-align:right">${T.massimo}<b id="n2"></b></div><div class="dito" id="di"></div><div class="c" style="top:1510px"><h1 style="font-size:78px" id="ti">${T.tira}</h1></div></div>
<div class="s" id="g"><div class="c" id="gt" style="top:170px"><h1 style="font-size:100px">${T.grafici}</h1></div><div class="c" id="gb" style="top:1690px;font-size:48px;opacity:0">${T.band}</div>${mazzo.map(x => `<img class="carta" src="${x}">`).join('')}</div>
<div class="s" id="w"><div id="muro">${muro.map(c => `<div>${c.map(x => `<img src="${x}">`).join('')}</div>`).join('')}</div></div>
<div class="s" id="h"><div class="c" id="lo" style="top:430px">${svg.replace('<svg', '<svg style="width:250px;border-radius:58px;box-shadow:0 0 0 6px #fff5"')}</div><div class="c" style="top:740px;font-size:190px;font-weight:780">Ciba</div>${T.fine.map((x, i) => `<div class="c fi" style="top:${1010 + i * 118}px;font-size:92px;font-weight:660">${x}</div>`).join('')}<div class="c" id="do" style="top:1500px;font-size:54px;opacity:.85">${T.dove}</div></div>
<script>
const $=i=>document.getElementById(i),q=(x,a,b)=>Math.max(0,Math.min(1,(x-a)/(b-a))),o=x=>1-Math.pow(1-x,4),io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
const detto=${JSON.stringify(T.detto)};
const scena=(id,t,a,b)=>{const e=$(id),v=o(q(t,a,a+.35))*(1-q(t,b-.22,b));e.style.opacity=v;e.style.transform='translateY('+(1-o(q(t,a,a+.5)))*70+'px)'};
window.vai=t=>{
 // Il primo fotogramma si legge già da solo: è quello che si vede scorrendo.
 scena('a',t,-1,2.1);$('num').style.transform='scale('+(1+.09*(1-o(q(t,0,.5)))+.05*Math.sin(Math.PI*q(t,.65,1)))+')';{const v=o(q(t,.65,.95));$('sic').style.opacity=v;$('sic').style.transform='scale('+(1.5-.5*v)+')'}
 scena('k',t,2,5.3);[['k1',2.1],['ko',2.55],['k2',2.7],['k3',3.5],['k4',4]].forEach(([i,k])=>{const v=o(q(t,k,k+.35));$(i).style.opacity=v;$(i).style.transform='scale('+(1.25-.25*v)+')'});
 scena('b',t,5.2,9);const n=Math.round(detto.length*q(t,5.8,7.1));$('bo').textContent=detto.slice(0,n)||' ';$('bo').style.opacity=q(t,5.65,5.8);const kk=o(q(t,7.35,7.7));$('ta').style.opacity=kk;$('ta').style.transform='scale('+(.7+.3*kk-.08*Math.sin(Math.PI*q(t,8.15,8.4)))+')';
 scena('c',t,8.9,13.3);[['v1',9.5],['op',10.4],['v2',10.6]].forEach(([i,k])=>{const v=o(q(t,k,k+.45));$(i).style.opacity=v;$(i).style.transform='translateY('+(1-v)*90+'px)'});
 scena('d',t,13.2,16.4);$('t1').style.transform='translateY('+(1-o(q(t,13.2,14)))*500+'px) scale('+(1+.06*q(t,13.6,16.4))+')';
 scena('e',t,16.3,20.6);const ap=o(q(t,16.5,17.4)),dr=io(q(t,18.4,19.7)),mi=583-103*ap,ma=583+177*ap-90*dr,sc=850;
 $('f1').style.width=ma/sc*100+'%';$('f2').style.width=mi/sc*100+'%';$('m1').style.left=mi/sc*100+'%';$('m2').style.left=ma/sc*100+'%';$('l1').style.left=583/sc*100+'%';$('n1').textContent=Math.round(mi/10)*10;$('n2').textContent=Math.round(ma/10)*10;
 $('di').style.left=90+900*ma/sc+'px';$('di').style.top='1035px';$('di').style.opacity=q(t,18.05,18.25)*(1-q(t,19.8,20));$('ti').style.opacity=o(q(t,17.5,17.9));
 scena('g',t,20.5,31.4);const PA=1.16,C=document.querySelectorAll('.carta');C.forEach((e,i)=>{const da=20.7+i*PA,en=o(q(t,da,da+.36)),ul=i===C.length-1,es=ul?0:io(q(t,da+PA-.06,da+PA+.24));e.style.opacity=en*(1-es);e.style.transform='translateY(-50%) translateY('+((1-en)*420-es*300)+'px) scale('+(.92+.08*en-.1*es)+') rotate('+((1-en)*(i%2?4:-4))+'deg)'});$('gb').style.opacity=.85*q(t,20.75+7*PA,20.95+7*PA);
 const w=o(q(t,31.2,31.7))*(1-q(t,34.3,34.6));$('w').style.opacity=w;$('muro').style.transform='rotate(-9deg) scale('+(1.2-.16*q(t,31.2,34.6))+')';document.querySelectorAll('#muro div').forEach((e,i)=>e.style.transform='translateY('+(i===1?-1:1)*(150-300*q(t,31.2,34.6))+'px)');
 scena('h',t,34.4,99);$('lo').style.transform='scale('+(.6+.4*o(q(t,34.4,34.9)))+')';document.querySelectorAll('.fi').forEach((e,i)=>{const v=o(q(t,34.8+i*.3,35.15+i*.3));e.style.opacity=v;e.style.transform='translateY('+(1-v)*40+'px)'});$('do').style.opacity=.85*q(t,35.9,36.2);
};</script>`;
  // Con dei secondi in coda (2,6.5,13) salva solo quei fotogrammi, per guardarli prima di fare il video.
  if (process.argv[3]) {
    const s = await b.newPage({ viewport: { width: 1080, height: 1920 } });
    await s.setContent(html);
    await s.evaluate(() => document.fonts.ready);
    mkdirSync(join(QUI, 'promo'), { recursive: true });
    for (const t of process.argv[3].split(',')) {
      await s.evaluate(x => (window as unknown as { vai: (t: number) => void }).vai(x), Number(t));
      await s.screenshot({ path: join(QUI, 'promo', `prova-${L}-${t}.jpg`), type: 'jpeg' });
    }
    process.exit();
  }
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
