// L'archivio del dispositivo, con o senza rete.
// Nel browser è IndexedDB. Sul telefono il diario sta nel database dell'app (Dati.kt), e IndexedDB è la seconda copia: il browser interno di Android
// può svuotarla da solo. All'avvio si uniscono, e quella rimasta indietro si completa.
import { unisciCopie } from '../../nucleo/calcoli.ts';
import type { Riga } from '../../nucleo/tipi.ts';
import { nativo, telefono } from './guscio.ts';
import { esempio } from './vetrina.ts';
let db: IDBDatabase | null = null;
let righe: Riga[] = [];
/** Le cose piccole (preferenze, computer collegati, messaggi in coda) come stanno nel database dell'app; null se non si è aperto. */
let cose: Map<string, unknown> | null = null;
let fotoQui = new Set<string>();
const p = <T>(r: IDBRequest<T>) =>
  new Promise<T>((si, no) => {
    r.onsuccess = () => si(r.result);
    r.onerror = () => no(r.error);
  });
const st = (n: string, m: IDBTransactionMode = 'readonly') => {
  if (!db) throw new Error('db');
  return db.transaction(n, m).objectStore(n);
};
/** Sul telefono la seconda copia può mancare senza fermare niente; nel browser è l'unica. */
async function seconda<T>(f: () => Promise<T>, altrimenti: T): Promise<T> {
  if (!cose) return f();
  try {
    return await f();
  } catch {
    return altrimenti;
  }
}
/** Il database dell'app per primo. Se non riesce, basta che riesca la seconda copia: all'avvio dopo si rimettono pari. */
async function tutteEDue(prima: () => Promise<unknown>, poi: () => Promise<unknown>) {
  if (!cose) return void (await poi());
  const e = await Promise.allSettled([prima(), poi()]);
  if (e.every(x => x.status === 'rejected')) throw (e[0] as PromiseRejectedResult).reason;
}

async function apriDb() {
  const nome = esempio ? 'ciba-esempio' : 'ciba';
  if (esempio)
    await new Promise<void>(si => {
      const r = indexedDB.deleteDatabase(nome);
      r.onsuccess = r.onerror = r.onblocked = () => si();
    });
  db = await new Promise<IDBDatabase>((si, no) => {
    const r = indexedDB.open(nome, 1);
    r.onupgradeneeded = () => {
      for (const s of ['righe', 'foto', 'cose']) r.result.createObjectStore(s);
    };
    r.onsuccess = () => si(r.result);
    r.onerror = () => no(r.error);
  });
  if (!esempio) void navigator.storage?.persist?.();
}
export async function apriMemoria() {
  let mie: Riga[] = [];
  if (telefono)
    try {
      // Un database rovinato si mette da parte da solo e il secondo tentativo ne trova uno nuovo, da riempire qui sotto.
      const leggi = () => nativo<{ righe: string; cose: Record<string, string>; foto: string[] }>('dati.leggi');
      const d = await leggi().catch(leggi);
      mie = JSON.parse(d.righe);
      fotoQui = new Set(d.foto);
      cose = new Map(Object.entries(d.cose).map(([k, v]) => [k, JSON.parse(v)]));
    } catch {
      /* resta la copia del browser */
    }
  await seconda(apriDb, undefined);
  const sue = await seconda(() => p(st('righe').getAll()) as Promise<Riga[]>, []);
  if (!cose) {
    righe = sue;
    return;
  }
  const u = unisciCopie(mie, sue);
  righe = u.intera;
  if (u.mancaAdA.length) await scriviQui(u.mancaAdA).catch(() => {});
  if (u.mancaAB.length) await seconda(() => scriviDb(u.mancaAB), undefined);
  // La prima volta con il database dell'app: ci passano anche preferenze, collegamenti e foto.
  const chiavi = (await seconda(() => p(st('cose').getAllKeys()), [])) as string[];
  for (const k of chiavi)
    if (!cose.has(k)) {
      const v = await seconda(() => p(st('cose').get(k)), undefined);
      if (v !== undefined) await salvaCosa(k, v).catch(() => {});
    }
  void portaFoto().catch(() => {});
}
async function portaFoto() {
  for (const id of (await p(st('foto').getAllKeys())) as string[]) {
    if (fotoQui.has(id)) continue;
    const b = (await p(st('foto').get(id))) as Blob | undefined;
    if (b) await salvaFoto(id, b);
  }
}
const scriviQui = async (rs: Riga[]) => {
  // A pezzi: un messaggio solo con anni di diario sarebbe enorme.
  for (let i = 0; i < rs.length; i += 500)
    await nativo('dati.righe', { coppie: rs.slice(i, i + 500).map(r => [`${r.t}/${r.id}`, JSON.stringify(r)]) });
};
const scriviDb = (rs: Riga[]) =>
  new Promise<void>((si, no) => {
    const s = st('righe', 'readwrite');
    for (const r of rs) s.put(r, `${r.t}/${r.id}`);
    s.transaction.oncomplete = () => si();
    s.transaction.onerror = s.transaction.onabort = () => no(s.transaction.error);
  });
/** Quelle trovate all'avvio. */
export const leggiRighe = async () => righe;
export const salvaRighe = (rs: Riga[]) =>
  tutteEDue(
    () => scriviQui(rs),
    async () => scriviDb(rs),
  );

const inB64 = async (b: Blob) => {
  const u = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
};
export async function leggiFoto(id: string): Promise<Blob | undefined> {
  if (cose) {
    const { b64 } = await nativo<{ b64: string | null }>('dati.foto', { id }).catch(() => ({ b64: null }));
    if (b64) return new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' });
  }
  return seconda(async () => p(st('foto').get(id)) as Promise<Blob | undefined>, undefined);
}
/** Le foto pesano: sul telefono una copia sola, come file dell'app. */
export async function salvaFoto(id: string, b: Blob) {
  if (cose)
    try {
      return void (await nativo('dati.salvaFoto', { id, b64: await inB64(b) }));
    } catch {
      /* si prova nel browser */
    }
  await p(st('foto', 'readwrite').put(b, id));
}
export const togliFoto = (id: string) =>
  tutteEDue(
    () => nativo('dati.togliFoto', { id }),
    async () => p(st('foto', 'readwrite').delete(id)),
  );
export const leggiCosa = async <T>(k: string) =>
  cose?.has(k)
    ? (structuredClone(cose.get(k)) as T)
    : seconda(async () => p(st('cose').get(k)) as Promise<T | undefined>, undefined);
export async function salvaCosa(k: string, v: unknown) {
  const t = JSON.stringify(v);
  cose?.set(k, JSON.parse(t));
  await tutteEDue(
    () => nativo('dati.cose', { coppie: [[k, t]] }),
    async () => p(st('cose', 'readwrite').put(v, k)),
  );
}
