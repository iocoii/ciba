// Il guscio Android, quando c'è. Nel browser queste cose si fanno come si può.
import { ErroreMotore, type Http } from '../../nucleo/motori.ts';

interface NativoJs {
  chiama(id: string, nome: string, dati: string): void;
}
declare global {
  interface Window {
    Nativo?: NativoJs;
    __nativo?: (id: string, ok: boolean, v: string) => void;
    __arrivo?: (v: string) => void;
    /** true se c'era qualcosa da chiudere */ __indietro?: () => boolean;
    __ritorno?: () => void;
    /** il lavoro da fare quando l'app non è davanti */ __sfondo?: () => void;
  }
}
export const telefono = !!window.Nativo;

const attese = new Map<string, { si: (v: unknown) => void; no: (e: Error) => void }>();
let n = 0;
window.__nativo = (id, ok, v) => {
  const a = attese.get(id);
  if (!a) return;
  attese.delete(id);
  if (ok) a.si(v ? JSON.parse(v) : null);
  else a.no(new Error(v));
};
export function nativo<T = unknown>(nome: string, dati: unknown = {}): Promise<T> {
  if (!window.Nativo) return Promise.reject(new Error('Solo sul telefono.'));
  return new Promise<T>((si, no) => {
    const id = String(++n);
    attese.set(id, { si: si as (v: unknown) => void, no });
    window.Nativo!.chiama(id, nome, JSON.stringify(dati));
  });
}

export interface RispostaHttp {
  stato: number;
  testo: string;
  b64?: string;
}
export async function rete(r: {
  url: string;
  metodo: string;
  intestazioni?: Record<string, string>;
  corpo?: string;
  corpoB64?: string;
  binario?: boolean;
  scadenza?: number;
}): Promise<RispostaHttp> {
  if (telefono) return nativo<RispostaHttp>('http', r);
  const corpo = r.corpoB64 ? Uint8Array.from(atob(r.corpoB64), c => c.charCodeAt(0)) : r.corpo;
  const x = await fetch(r.url, {
    method: r.metodo,
    headers: r.intestazioni,
    body: corpo,
    signal: AbortSignal.timeout(r.scadenza ?? 190_000),
  });
  if (r.binario) {
    const b = new Uint8Array(await x.arrayBuffer());
    let s = '';
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return { stato: x.status, testo: '', b64: btoa(s) };
  }
  return { stato: x.status, testo: await x.text() };
}
export const httpMotori: Http = async r => {
  try {
    return await rete({ ...r, scadenza: 190_000 });
  } catch {
    throw new ErroreMotore('rete', 'Non riesco a raggiungere il fornitore.', Date.now() + 45_000);
  }
};

export const vibra = (ms = 8) => {
  if (telefono) void nativo('vibra', { ms }).catch(() => {});
  else navigator.vibrate?.(ms);
};
export async function copia(testo: string) {
  if (telefono) await nativo('copia', { testo });
  else await navigator.clipboard.writeText(testo);
}
export async function incolla(): Promise<string> {
  if (telefono) return (await nativo<{ testo: string }>('incolla')).testo;
  return navigator.clipboard.readText();
}
export async function salvaFile(nome: string, testo: string, mime = 'application/json') {
  if (telefono) {
    await nativo('salva', { nome, testo, mime });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([testo], { type: mime }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
