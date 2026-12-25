// Il database del dispositivo: IndexedDB, sempre qui, con o senza rete.
import type { Riga } from '../../nucleo/tipi.ts';
import { esempio } from './vetrina.ts';
let db: IDBDatabase;
const p = <T>(r: IDBRequest<T>) =>
  new Promise<T>((si, no) => {
    r.onsuccess = () => si(r.result);
    r.onerror = () => no(r.error);
  });
export async function apriMemoria() {
  const nome = esempio ? 'ciba-esempio' : 'ciba';
  if (esempio)
    await new Promise<void>(si => {
      const r = indexedDB.deleteDatabase(nome);
      r.onsuccess = r.onerror = r.onblocked = () => si();
    });
  db = await new Promise((si, no) => {
    const r = indexedDB.open(nome, 1);
    r.onupgradeneeded = () => {
      for (const s of ['righe', 'foto', 'cose']) r.result.createObjectStore(s);
    };
    r.onsuccess = () => si(r.result);
    r.onerror = () => no(r.error);
  });
  if (!esempio) void navigator.storage?.persist?.();
}
const st = (n: string, m: IDBTransactionMode = 'readonly') => db.transaction(n, m).objectStore(n);
export const leggiRighe = () => p(st('righe').getAll()) as Promise<Riga[]>;
export function salvaRighe(rs: Riga[]) {
  return new Promise<void>((si, no) => {
    const t = db.transaction('righe', 'readwrite');
    for (const r of rs) t.objectStore('righe').put(r, `${r.t}/${r.id}`);
    t.oncomplete = () => si();
    t.onerror = () => no(t.error);
  });
}
export const leggiFoto = (id: string) => p(st('foto').get(id)) as Promise<Blob | undefined>;
export const salvaFoto = (id: string, b: Blob) => p(st('foto', 'readwrite').put(b, id));
export const togliFoto = (id: string) => p(st('foto', 'readwrite').delete(id));
export const leggiCosa = <T>(k: string) => p(st('cose').get(k)) as Promise<T | undefined>;
export const salvaCosa = (k: string, v: unknown) => p(st('cose', 'readwrite').put(v, k));
export const chiaviFoto = () => p(st('foto').getAllKeys()) as Promise<string[]>;
