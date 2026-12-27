// Il server di Ciba. Non è indispensabile: l'app vive sul telefono. Serve a rispondere al telefono,
// a tenere una copia dei dati, a portare dentro la band e a far lavorare gli agenti.
import { menu } from '../nucleo/menu.ts';
import { spesa, spesaParole } from '../nucleo/spesa.ts';
import { frasi, lunediDi, settimana } from '../nucleo/settimana.ts';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir, hostname, networkInterfaces } from 'node:os';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODEX } from '../nucleo/casa.ts';
import { chiediCodex, type ConfigCodex } from './codex.ts';
import { Deposito, idFotoValido } from './deposito.ts';
import { copiaGiornaliera } from './copie.ts';
import { importaBand, ripartiBand } from './band.ts';
import { bandBreve, bandDi, righeBand } from '../nucleo/band.ts';
import { completo, obiettivo, quadroParole } from '../nucleo/corpo.ts';
import { apriTabella } from '../nucleo/tabella.ts';
import { paginaCollega } from './collega.ts';
import { chiediApi, ErroreMotore, modelliApi, type Http, type Richiesta } from '../nucleo/motori.ts';
import {
  aggiungi,
  chiediATutti,
  host,
  indirizzoBuono,
  LUNA,
  luna,
  nomeCervello,
  PROVA,
  type Cervello,
} from '../nucleo/cervelli.ts';
import { messaggio, promptEsterno, SISTEMA } from '../nucleo/prompt.ts';
import { ErroreJson, leggi, trovaJson } from '../nucleo/json.ts';
import { applica } from '../nucleo/applica.ts';
import { alimentiUsati, bereDel, giornoDi, nuovoId, oraDi, sommaPasti } from '../nucleo/calcoli.ts';
import { datiPerAnalisi, schemaFormato } from '../nucleo/formato.ts';
import { leggiCsv, pesiDaFile } from '../nucleo/dispositivi.ts';
import type { Riga } from '../nucleo/tipi.ts';

const QUI = dirname(fileURLToPath(import.meta.url));
const E = process.env;
const PORTA = Number(E.CIBA_PORTA ?? 8096);
const DATI = E.CIBA_DATI ?? join(homedir(), '.local/share/ciba-diario');
const CONFIG = E.CIBA_CONFIG ?? join(homedir(), '.config/ciba-diario/config.json');
const WEB = E.CIBA_WEB ?? join(QUI, '../dist');
const APK =
  E.CIBA_APK ??
  join(
    QUI,
    '../android/ciba.apk',
  ); /** Un file con i giorni della band che si aggiorna da solo, se ce n'è uno: `fileBand` in config. */
const fileBand = () => E.CIBA_BAND ?? config.fileBand ?? '';

interface Config {
  chiave: string;
  /** se portare dentro i dati della band, ognuno col suo giorno */ band: boolean;
  fileBand?: string;
  reteDiCasa: boolean;
  /** la rete su cui è stata accesa: altrove resta chiusa */ casa?: string;
  /** chi capisce i pasti, in ordine. «luna» è Codex, con le sue impostazioni qui sotto */ cervelli: (Cervello & {
    chiave?: string;
  })[];
  codex: ConfigCodex;
  nodi: Nodo[];
}
/** Un altro computer con Ciba: PC e server si allineano fra loro, senza che uno comandi. */
interface Nodo {
  nome: string;
  url: string;
  chiave: string;
  dal: number;
  mandato: number;
  visto?: number;
  vivo?: boolean;
}
function caricaConfig(): Config {
  const base: Config = {
    chiave: randomBytes(24).toString('base64url'),
    band: true,
    reteDiCasa: false,
    cervelli: CODEX ? [luna()] : [],
    codex: { modello: 'gpt-6-luna', sforzo: 'low' },
    nodi: [],
  };
  let c = base;
  if (existsSync(CONFIG)) {
    const l = JSON.parse(readFileSync(CONFIG, 'utf8'));
    const { preferito, api, ...x } = l;
    const { attivo, ...codex } = { ...base.codex, ...l.codex };
    // Fino alla 1.4 c'era una chiave sola accanto a Codex.
    if (!x.cervelli) {
      x.cervelli = [luna(codex.modello, attivo !== false)];
      if (api?.base && api.modello && api.chiave)
        x.cervelli.splice(preferito === 'api' ? 0 : 1, 0, {
          id: 'prima',
          fornitore: api.fornitore,
          base: api.base,
          modello: api.modello,
          acceso: true,
          chiave: api.chiave,
          coda: api.chiave.slice(-4),
        });
    }
    c = { ...base, ...x, codex };
    if (!CODEX) c.cervelli = c.cervelli.filter(z => z.id !== LUNA);
  }
  salvaConfig(c);
  return c;
}
function salvaConfig(c: Config) {
  mkdirSync(dirname(CONFIG), { recursive: true, mode: 0o700 });
  writeFileSync(CONFIG + '.nuovo', JSON.stringify(c, null, 2), { mode: 0o600 });
  renameSync(CONFIG + '.nuovo', CONFIG);
  chmodSync(CONFIG, 0o600);
}

const tabella = apriTabella(JSON.parse(readFileSync(join(QUI, '../nucleo/tabella.json'), 'utf8')));
let config = caricaConfig();
const dep = new Deposito(DATI);
const ascoltatori = new Set<ServerResponse>();
const avvisa = () => {
  for (const r of ascoltatori) r.write(`data: ${dep.segnalibro}\n\n`);
};
const scrivi = (righe: Riga[]) => {
  const n = dep.scrivi(righe);
  if (n) {
    avvisa();
    setTimeout(() => void allinea(), 500);
  }
  return n;
};
const togliBand = () =>
  scrivi(
    dep.archivio
      .tutte('band')
      .filter(r => r.id.length === 10)
      .map(r => ({ ...r, via: true, agg: Date.now() })),
  );
const band = () => {
  if (!config.band) return;
  try {
    if (importaBand(dep, fileBand())) avvisa();
  } catch (e) {
    console.error('band', e);
  }
};
if (!config.band) togliBand();
band();
setInterval(band, 5 * 60_000).unref();
const copia = () => {
  try {
    copiaGiornaliera(dep, DATI);
  } catch (e) {
    console.error('copia', e);
  }
};
setTimeout(copia, 20_000).unref();
setInterval(copia, 3_600_000).unref();

const http: Http = async r => {
  try {
    const x = await fetch(r.url, {
      method: r.metodo,
      headers: r.intestazioni,
      body: r.corpo,
      signal: AbortSignal.timeout(180_000),
    });
    return { stato: x.status, testo: await x.text() };
  } catch (e) {
    throw new ErroreMotore('rete', `Non raggiungo il provider: ${(e as Error).message}`, Date.now() + 60_000);
  }
};

let inCorso = false;
async function allinea() {
  if (inCorso || !config.nodi.length) return;
  inCorso = true;
  try {
    for (const n of config.nodi)
      try {
        const h = { 'x-ciba-chiave': n.chiave, 'content-type': 'application/json' };
        const adesso = Date.now();
        const fin = dep.segnalibro;
        const a = AbortSignal.timeout(15_000);
        const x = await fetch(`${n.url}/api/sync`, {
          method: 'POST',
          headers: h,
          signal: a,
          body: JSON.stringify({ dal: n.dal, righe: n.visto ? dep.dopo(n.mandato) : dep.dopo(0) }),
        });
        if (!x.ok) throw new Error(String(x.status));
        const d = (await x.json()) as { righe: Riga[]; segnalibro: number };
        if (dep.scrivi(d.righe)) avvisa();
        n.dal = d.segnalibro;
        n.mandato = fin;
        n.visto = adesso;
        n.vivo = true;
        for (const f of dep.archivio.tutte('foto')) {
          const qui = dep.leggiFoto(f.id);
          if (fotoFatte.has(`${n.url}/${f.id}`)) continue;
          const u = `${n.url}/api/foto/${f.id}`;
          const c = await fetch(u, { method: 'HEAD', headers: h, signal: AbortSignal.timeout(8000) });
          if (qui && !c.ok)
            await fetch(u, {
              method: 'PUT',
              headers: { ...h, 'content-type': 'image/jpeg' },
              body: new Uint8Array(qui),
              // Un nodo che si blocca a metà non deve fermare gli altri: la foto si riprova al giro dopo.
              signal: AbortSignal.timeout(60_000),
            });
          else if (!qui && c.ok)
            dep.salvaFoto(
              f.id,
              Buffer.from(await (await fetch(u, { headers: h, signal: AbortSignal.timeout(60_000) })).arrayBuffer()),
            );
          if (qui || c.ok) fotoFatte.add(`${n.url}/${f.id}`);
        }
      } catch {
        n.vivo = false;
      }
    salvaConfig(config);
  } finally {
    inCorso = false;
  }
}
const fotoFatte = new Set<string>();
setInterval(() => void allinea(), 60_000).unref();
setTimeout(() => void allinea(), 1500);

const unCervello = async (
  c: Config['cervelli'][number],
  r: Richiesta,
): Promise<{ testo: string; motore: 'luna' | 'api'; modello: string; nome: string }> =>
  c.id === LUNA
    ? { testo: await chiediCodex(config.codex, r), motore: 'luna', modello: config.codex.modello, nome: 'Luna' }
    : { testo: await chiediApi(c, c.chiave ?? '', r, http), motore: 'api', modello: c.modello, nome: nomeCervello(c) };
const cervello = (r: Richiesta) =>
  chiediATutti(
    config.cervelli,
    r.immagini.length > 0,
    c => unCervello(c, r),
    () => salvaConfig(config),
  );
/** Tutto quello che si fa sui fornitori dalle Impostazioni. La chiave entra e non esce più: si vedono solo le ultime lettere. */
async function gestisciCervelli(b: {
  azione?: string;
  id?: string;
  ids?: string[];
  acceso?: boolean;
  chiave?: string;
  cervello?: Cervello;
}) {
  const l = config.cervelli;
  const c = l.find(x => x.id === (b.id ?? b.cervello?.id));
  const chiave = b.chiave?.trim();
  const n = b.cervello;
  if (n && !indirizzoBuono(n.base)) throw new Rifiuto(400, 'L’indirizzo deve cominciare con https://');
  if (n && c && !chiave && host(n.base) !== host(c.base))
    throw new Rifiuto(400, 'Con un indirizzo diverso serve la sua chiave.');
  if (b.azione === 'modelli' && n) return { modelli: await modelliApi(n, chiave || c?.chiave || '', http) };
  if (b.azione === 'prova' && c) {
    const t = Date.now();
    delete c.pausa;
    delete c.cieco;
    try {
      await unCervello(c, PROVA);
      c.esito = { quando: Date.now(), ok: true, ms: Date.now() - t };
    } catch (e) {
      c.esito = {
        quando: Date.now(),
        ok: false,
        dice: (e as Error).message,
        causa: e instanceof ErroreMotore ? e.causa : 'altro',
      };
      throw e;
    } finally {
      salvaConfig(config);
    }
    return { ...statoPubblico(), locale: true, ms: c.esito.ms };
  }
  if (b.azione === 'salva' && n) {
    const k = chiave || c?.chiave;
    if (!k) throw new Rifiuto(400, 'Manca la chiave.');
    if (!n.modello?.trim()) throw new Rifiuto(400, 'Manca il modello.');
    const nuovo = {
      id: c?.id ?? (/^[\w-]{3,60}$/.test(n.id) && n.id !== LUNA ? n.id : nuovoId()),
      fornitore: String(n.fornitore),
      base: n.base.trim(),
      modello: n.modello.trim(),
      acceso: n.acceso !== false,
      chiave: k,
      coda: k.slice(-4),
      usi: c?.usi,
      ultimo: c?.ultimo,
    };
    config.cervelli = c ? l.map(x => (x === c ? nuovo : x)) : aggiungi(l, nuovo);
  } else if (b.azione === 'togli' && c && c.id !== LUNA) config.cervelli = l.filter(x => x !== c);
  else if (b.azione === 'accendi' && c) {
    c.acceso = !!b.acceso;
    delete c.pausa;
    delete c.esito;
  } else if (b.azione === 'ordine' && b.ids)
    config.cervelli = [
      ...b.ids.map(i => l.find(x => x.id === i)).filter(x => !!x),
      ...l.filter(x => !b.ids!.includes(x.id)),
    ];
  else throw new Rifiuto(400, 'Non ho capito che cosa cambiare.');
  salvaConfig(config);
  return { ...statoPubblico(), locale: true };
}

// ---- rete ----
const LOCALI = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const daQui = (q: IncomingMessage) =>
  LOCALI.has(q.socket.remoteAddress ?? '') && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(q.headers.host ?? '');
function stessaOrigine(q: IncomingMessage) {
  const o = q.headers.origin;
  if (!o) return true;
  try {
    return new URL(o).host === q.headers.host;
  } catch {
    return false;
  }
}
function haChiave(q: IncomingMessage) {
  const c = Buffer.from(String(q.headers['x-ciba-chiave'] ?? ''));
  const v = Buffer.from(config.chiave);
  return c.length === v.length && timingSafeEqual(c, v);
}
const indirizziDi = () => {
  const tail: string[] = [],
    casa: string[] = [];
  for (const [nome, l] of Object.entries(networkInterfaces()))
    for (const i of l ?? []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(i.address)) tail.push(i.address);
      else if (/^(192\.168|10)\./.test(i.address) && !/^(virbr|docker|br-|veth)/.test(nome)) casa.push(i.address);
    }
  return { tail, casa };
};
/** La rete a cui siamo collegati adesso, riconosciuta dal suo router. */
function reteAttuale(): string | null {
  try {
    const via = readFileSync('/proc/net/route', 'utf8')
      .split('\n')
      .map(r => r.split('\t'))
      .find(r => r[1] === '00000000' && r[2] !== '00000000');
    if (!via) return null;
    const n = parseInt(via[2], 16);
    const ip = [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255].join('.');
    const mac = readFileSync('/proc/net/arp', 'utf8')
      .split('\n')
      .map(r => r.split(/\s+/))
      .find(r => r[0] === ip)?.[3];
    return mac && mac !== '00:00:00:00:00:00' ? mac : null;
  } catch {
    return null;
  }
}
const aCasa = () => config.reteDiCasa && !!config.casa && config.casa === reteAttuale();
const collegamento = () => {
  const { tail, casa } = indirizziDi();
  return {
    nome: hostname(),
    chiave: config.chiave,
    indirizzi: [...tail, ...(aCasa() ? casa : [])].map(a => `http://${a}:${PORTA}`),
  };
};

class Rifiuto extends Error {
  stato: number;
  causa: string;
  constructor(stato: number, m: string, causa = 'altro') {
    super(m);
    this.stato = stato;
    this.causa = causa;
  }
}
const json = (r: ServerResponse, x: unknown, stato = 200) => {
  r.writeHead(stato, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  r.end(JSON.stringify(x));
};
async function corpo(q: IncomingMessage, max = 64 * 2 ** 20): Promise<Buffer> {
  const p: Buffer[] = [];
  let n = 0;
  for await (const b of q) {
    n += b.length;
    if (n > max) throw new Rifiuto(413, 'Troppo grande.');
    p.push(b);
  }
  return Buffer.concat(p);
}
async function corpoJson<T>(q: IncomingMessage): Promise<T> {
  try {
    return JSON.parse((await corpo(q)).toString('utf8'));
  } catch (e) {
    if (e instanceof Rifiuto) throw e;
    throw new Rifiuto(400, 'JSON non valido.');
  }
}

/** Quale versione dell'app c'è qui da installare. */
const codiceApk = () => {
  try {
    return existsSync(APK) ? Number(readFileSync(`${APK}.codice`, 'utf8')) || undefined : undefined;
  } catch {
    return undefined;
  }
};
/** Chi scarica Ciba di solito non ha Codex: allora Luna non va mostrata come pronta. */
const codexCe = () => CODEX && (E.PATH ?? '').split(':').some(p => p && existsSync(join(p, 'codex')));
const statoPubblico = () => ({
  ciba: 1,
  nome: hostname(),
  apk: codiceApk(),
  band: config.band,
  cervelli: config.cervelli.map(({ chiave: _k, ...c }) =>
    c.id === LUNA ? { ...c, modello: config.codex.modello } : c,
  ),
  codex: { modello: config.codex.modello, sforzo: config.codex.sforzo, ce: codexCe() },
  nodi: config.nodi.map(n => ({ nome: n.nome, url: n.url, vivo: n.vivo, visto: n.visto })),
});

async function rispondi(q: IncomingMessage, r: ServerResponse) {
  const url = new URL(q.url ?? '/', 'http://x');
  const p = url.pathname;
  const m = q.method ?? 'GET';
  const locale = daQui(q);
  r.setHeader('x-content-type-options', 'nosniff');
  r.setHeader('referrer-policy', 'no-referrer');
  if (p.startsWith('/api/')) {
    if (!stessaOrigine(q)) throw new Rifiuto(403, 'Origine non ammessa.');
    if (!locale && !haChiave(q)) throw new Rifiuto(401, 'Questo dispositivo non è collegato.', 'chiave');
    if (p === '/api/stato' && m === 'GET') return json(r, { ...statoPubblico(), locale });
    if (p === '/api/sync' && m === 'POST') {
      const b = await corpoJson<{ dal?: number; righe?: Riga[] }>(q);
      const prima = b.dal ?? 0;
      scrivi(b.righe ?? []);
      // Se il segnalibro è più avanti del nostro, il database è stato rifatto: si rimanda tutto.
      return json(r, { righe: dep.dopo(prima > dep.segnalibro ? 0 : prima), segnalibro: dep.segnalibro });
    }
    if (p === '/api/eventi' && m === 'GET') {
      r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      r.write(`data: ${dep.segnalibro}\n\n`);
      ascoltatori.add(r);
      q.on('close', () => ascoltatori.delete(r));
      return;
    }
    const foto = /^\/api\/foto\/([\w-]+)$/.exec(p);
    if (foto && idFotoValido(foto[1])) {
      if (m === 'PUT') {
        const b = await corpo(q, 16 * 2 ** 20);
        if (b[0] !== 0xff || b[1] !== 0xd8) throw new Rifiuto(400, 'La foto deve essere JPEG.');
        dep.salvaFoto(foto[1], b);
        return json(r, { ok: true });
      }
      const b = dep.leggiFoto(foto[1]);
      if (!b) throw new Rifiuto(404, 'Foto non presente.');
      if (m === 'HEAD') {
        r.writeHead(200);
        return r.end();
      }
      r.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable' });
      return r.end(b);
    }
    if (p === '/api/cervello' && m === 'POST') return json(r, await cervello(await corpoJson<Richiesta>(q)));
    if (p.startsWith('/api/agente/')) return agente(p.slice(12), m, q, r, url);
    // Da qui in poi solo da questo computer: chiavi e rete non si toccano da fuori.
    if (!locale) throw new Rifiuto(403, 'Si cambia solo dal computer.');
    if (p === '/api/collega' && m === 'GET')
      return json(r, { ...collegamento(), reteDiCasa: config.reteDiCasa, apk: existsSync(APK) });
    if (p === '/api/config' && m === 'POST') {
      const b = await corpoJson<{ band?: boolean; reteDiCasa?: boolean; codex?: Partial<Config['codex']> }>(q);
      const c: Config = structuredClone(config);
      if (typeof b.reteDiCasa === 'boolean') {
        c.reteDiCasa = b.reteDiCasa;
        if (b.reteDiCasa) {
          const r = reteAttuale();
          if (!r) throw new Rifiuto(400, 'Non riconosco la rete: collegati al Wi-Fi di casa e riprova.');
          c.casa = r;
        }
      }
      if (typeof b.band === 'boolean') c.band = b.band;
      if (b.codex) {
        if (b.codex.modello && /^[\w.:-]{1,80}$/.test(b.codex.modello)) c.codex.modello = b.codex.modello;
        if (b.codex.sforzo && /^(low|medium|high|xhigh)$/.test(b.codex.sforzo)) c.codex.sforzo = b.codex.sforzo;
      }
      const prima = config.band;
      config = c;
      salvaConfig(c);
      if (prima && !c.band) togliBand();
      if (!prima && c.band) {
        ripartiBand();
        band();
      }
      apri();
      return json(r, statoPubblico());
    }
    if (p === '/api/nodi' && m === 'POST') {
      const b = await corpoJson<{ link?: string; togli?: string }>(q);
      if (b.togli) config.nodi = config.nodi.filter(n => n.url !== b.togli);
      else {
        const u = new URLSearchParams((b.link ?? '').slice((b.link ?? '').search(/[?#]/) + 1));
        const chiave = u.get('k'),
          nome = u.get('n') ?? 'altro computer';
        const url = (u.get('u') ?? '').split(',').find(x => /^https?:\/\/[\w.:-]+$/.test(x));
        if (!chiave || !url) throw new Rifiuto(400, 'Questo non è un link di Ciba.');
        if (chiave === config.chiave) throw new Rifiuto(400, 'Questo è il link di questo computer.');
        config.nodi = [...config.nodi.filter(n => n.nome !== nome), { nome, url, chiave, dal: 0, mandato: 0 }];
      }
      salvaConfig(config);
      await allinea();
      return json(r, statoPubblico());
    }
    if (p === '/api/cervelli' && m === 'POST') return json(r, await gestisciCervelli(await corpoJson(q)));
    throw new Rifiuto(404, 'Non esiste.');
  }
  if (m !== 'GET' && m !== 'HEAD') throw new Rifiuto(405, 'No.');
  if (p === '/collega') {
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return r.end(paginaCollega(existsSync(APK)));
  }
  if (p === '/ciba.apk') {
    if (!existsSync(APK)) throw new Rifiuto(404, 'APK non ancora compilato.');
    r.writeHead(200, {
      'content-type': 'application/vnd.android.package-archive',
      'content-length': statSync(APK).size,
      'content-disposition': 'attachment; filename="Ciba.apk"',
    });
    return r.end(readFileSync(APK));
  }
  let chiaro = '/';
  try {
    chiaro = decodeURIComponent(p);
  } catch {
    throw new Rifiuto(400, 'Indirizzo non valido.');
  }
  const rel = normalize(chiaro).replace(/^[/\\]+/, '');
  let f = join(WEB, rel || 'index.html');
  if (!f.startsWith(WEB) || !existsSync(f) || !statSync(f).isFile()) f = join(WEB, 'index.html');
  if (!existsSync(f)) throw new Rifiuto(503, 'Interfaccia non compilata: npm run build.');
  r.writeHead(200, {
    'content-type': MIME[extname(f)] ?? 'application/octet-stream',
    'cache-control': rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  r.end(readFileSync(f));
}
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

/** Le stesse cose che fa l'app, per gli agenti e per il comando `ciba`. */
async function agente(cosa: string, m: string, q: IncomingMessage, r: ServerResponse, url: URL) {
  const a = dep.archivio;
  const giorno = url.searchParams.get('giorno') ?? giornoDi(new Date());
  if (cosa === 'giorno' && m === 'GET') {
    const ps = a.pastiDel(giorno);
    const s = sommaPasti(ps.map(p => p.d));
    return json(r, {
      giorno,
      riferimenti: a.profilo(),
      totale: s.valori,
      parziali: [...s.parziali],
      pasti: ps.map(p => ({ id: p.id, ...p.d })),
      attivita: a
        .tutte('attivita')
        .filter(x => x.d.giorno === giorno)
        .map(x => x.d),
      band: bandBreve(bandDi(a, giorno)),
      corpo: quadroParole(a, giorno).split('\n').filter(Boolean),
      completo: completo(a, giorno).si,
      bevuto: bereDel(a, giorno),
      peso: a.prendi('peso', giorno)?.d.kg ?? null,
    });
  }
  if (cosa === 'periodo' && m === 'GET') {
    const giorni = [...new Set(a.tutte('pasto').map(p => p.d.giorno))]
      .sort()
      .slice(-Number(url.searchParams.get('ultimi') ?? 14));
    return json(r, {
      nota: 'Solo giorni con pasti registrati: gli altri sono senza dati, non digiuni.',
      giorni: giorni.map(g => {
        const ps = a.pastiDel(g);
        return {
          giorno: g,
          totale: sommaPasti(ps.map(p => p.d)).valori,
          pasti: ps.map(p => p.d.titolo),
          band: bandBreve(bandDi(a, g)),
          completo: completo(a, g).si,
          obiettivo_kcal: obiettivo(a, g).energia,
        };
      }),
    });
  }
  if (cosa === 'alimenti' && m === 'GET') return json(r, { alimenti: alimentiUsati(a) });
  if (cosa === 'spesa' && m === 'GET') {
    const s = spesa(a),
      x = menu(a);
    return json(r, {
      parole: spesaParole(a).split('\n').filter(Boolean),
      menu: x && {
        giorni: x.giorni,
        piatti: x.piatti.map(y => ({ titolo: y.p.titolo, momento: y.m, volte: y.volte, kcal: Math.round(y.p.kcal) })),
        da_comprare: x.compra,
        forse_gia_in_casa: x.casa,
        al_giorno: x.medie ?? null,
      },
      forse_in_casa: s.casa.map(c => ({
        nome: c.d.nome,
        dice: c.dice,
        comprato: c.d.giorno,
        sparisce_fra_giorni: c.resta,
      })),
      nota: 'Quello in casa è un indizio, non un inventario.',
    });
  }
  if (cosa === 'settimana' && m === 'GET') {
    const s = settimana(a, lunediDi(giorno));
    const { dieta: _, ...x } = s;
    return json(r, { frasi: frasi(s), ...x });
  }
  if (cosa === 'schema' && m === 'GET') return json(r, schemaFormato());
  if (cosa === 'analisi' && m === 'GET')
    return json(r, { testo: datiPerAnalisi(a, Math.max(1, Number(url.searchParams.get('ultimi') ?? 30) || 30)) });
  if (cosa === 'prompt' && m === 'GET') return json(r, { prompt: promptEsterno(a) });
  if (m !== 'POST') throw new Rifiuto(404, 'Non esiste.');
  const b = await corpoJson<{ testo?: string; json?: unknown }>(q);
  if (cosa === 'bere') {
    const x = b as { nome?: string; ml?: number; caffeina_mg?: number };
    if (!(Number(x.ml) > 0)) throw new Rifiuto(400, 'Mancano i ml.');
    const d = {
      giorno,
      ora: oraDi(new Date()),
      nome: x.nome || 'Acqua',
      ml: Number(x.ml),
      ...(Number(x.caffeina_mg) > 0 ? { caffeina_mg: Number(x.caffeina_mg) } : {}),
    };
    scrivi([{ t: 'sorso', id: nuovoId(), agg: Date.now(), d }]);
    return json(r, { scritto: d });
  }
  if (cosa === 'messaggio') {
    if (!b.testo?.trim()) throw new Rifiuto(400, 'Manca il testo.');
    const x = await cervello({
      sistema: SISTEMA,
      testo: messaggio(a, { testo: b.testo, giornoMostrato: giorno }),
      immagini: [],
    });
    const e = applica(a, leggi(trovaJson(x.testo)), {
      fonte: { tipo: x.motore, modello: x.modello, nome: x.nome },
      testo: b.testo,
      tabella,
    });
    scrivi(e.righe);
    return json(r, { scritto: e.righe.filter(z => z.t !== 'alimento') });
  }
  // Qualunque dispositivo può arrivare da qui: basta un programma che mandi {"days":[{"date","steps","calories_kcal","resting_hr_bpm","sleep":{"total_minutes"}}]}, o un CSV.
  if (cosa === 'corpo') {
    const x = typeof b.testo === 'string' ? leggiCsv(b.testo) : (b as unknown as ReturnType<typeof leggiCsv>);
    if (!x || !Array.isArray(x.days)) throw new Rifiuto(400, 'Non trovo una colonna con la data e almeno una misura.');
    const n = scrivi([...righeBand({ days: x.days, fonte: 'file' }), ...pesiDaFile(a, x.pesi)]);
    return json(r, { giorni: x.days.length, scritte: n });
  }
  if (cosa === 'json') {
    const e = applica(a, leggi(typeof b.json === 'string' ? trovaJson(b.json) : (b.json ?? b)), {
      fonte: { tipo: 'json' },
      tabella,
    });
    scrivi(e.righe);
    return json(r, {
      scritto: e.righe.filter(z => z.t !== 'alimento'),
      ...(e.mancanti.length ? { da_completare: e.mancanti } : {}),
    });
  }
  throw new Rifiuto(404, 'Non esiste.');
}

const gestore = (q: IncomingMessage, r: ServerResponse) => {
  rispondi(q, r).catch(e => {
    if (r.headersSent) return r.end();
    if (e instanceof Rifiuto) return json(r, { errore: e.message, causa: e.causa }, e.stato);
    if (e instanceof ErroreMotore) return json(r, { errore: e.message, causa: e.causa, riprova: e.riprova }, 502);
    if (e instanceof ErroreJson) return json(r, { errore: e.message, causa: 'formato' }, 422);
    console.error(e);
    json(r, { errore: 'Errore interno.', causa: 'altro' }, 500);
  });
};

// Sempre su questo computer e su Tailscale; sulla rete di casa solo se lo si accende.
const aperti = new Map<string, ReturnType<typeof createServer>>();
function apri() {
  const { tail, casa } = indirizziDi();
  const voluti = new Set(['127.0.0.1', ...(E.CIBA_SOLO_LOCALE ? [] : [...tail, ...(aCasa() ? casa : [])])]);
  for (const [ip, s] of aperti)
    if (!voluti.has(ip)) {
      s.close();
      s.closeAllConnections();
      aperti.delete(ip);
    }
  for (const ip of voluti)
    if (!aperti.has(ip)) {
      const s = createServer({ requestTimeout: 0 }, gestore);
      aperti.set(ip, s);
      s.on('error', e => {
        aperti.delete(ip);
        console.error(`${ip}: ${(e as Error).message}`);
        if (ip === '127.0.0.1') process.exit(1);
      });
      s.listen(PORTA, ip, () => console.log(`Ciba su http://${ip}:${PORTA}`));
    }
}
apri();
setInterval(apri, 30_000).unref();
for (const s of ['SIGTERM', 'SIGINT'] as const)
  process.on(s, () => {
    for (const r of ascoltatori) r.end();
    dep.db.close();
    process.exit(0);
  });
