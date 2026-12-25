import { leggiFoto, salvaFoto, togliFoto } from './memoria.ts';
import { giornoDi, nuovoId, oraDi } from '../../nucleo/calcoli.ts';

/** L'ora di scatto scritta nella foto (EXIF): così una foto di pranzo caricata la sera resta un pranzo. */
export function oraScatto(b: ArrayBuffer): string | null {
  try {
    const v = new DataView(b);
    if (v.getUint16(0) !== 0xffd8) return null;
    let i = 2;
    while (i < v.byteLength - 4) {
      const m = v.getUint16(i),
        l = v.getUint16(i + 2);
      if (m === 0xffe1 && v.getUint32(i + 4) === 0x45786966) {
        const t = i + 10,
          le = v.getUint16(t) === 0x4949;
        const u16 = (o: number) => v.getUint16(t + o, le),
          u32 = (o: number) => v.getUint32(t + o, le);
        const cerca = (d: number, tag: number) => {
          const n = u16(d);
          for (let k = 0; k < n; k++) if (u16(d + 2 + k * 12) === tag) return d + 2 + k * 12;
          return 0;
        };
        const ex = cerca(u32(4), 0x8769);
        const d = ex ? cerca(u32(ex + 8), 0x9003) : 0;
        if (!d) return null;
        let s = '';
        for (let k = 0; k < 16; k++) s += String.fromCharCode(v.getUint8(t + u32(d + 8) + k));
        const x = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d)/.exec(s);
        return x ? `${x[1]}-${x[2]}-${x[3]}T${x[4]}` : null;
      }
      if ((m & 0xff00) !== 0xff00) return null;
      i += 2 + l;
    }
  } catch {
    /* niente data */
  }
  return null;
}
export interface FotoPresa {
  id: string;
  url: string;
  ora: string | null;
  mime: string;
  larghezza: number;
  altezza: number;
  /** la foto intera, finché non si manda: a uno scontrino serve più dettaglio */ intera: Blob;
}
export async function prendiFoto(f: Blob): Promise<FotoPresa> {
  const ora = oraScatto(await f.slice(0, 262144).arrayBuffer());
  const im = await createImageBitmap(f, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1280 / Math.max(im.width, im.height));
  const t = document.createElement('canvas');
  t.width = Math.round(im.width * k);
  t.height = Math.round(im.height * k);
  t.getContext('2d')!.drawImage(im, 0, 0, t.width, t.height);
  im.close();
  const b = await new Promise<Blob>((si, no) => t.toBlob(x => (x ? si(x) : no(new Error('foto'))), 'image/jpeg', 0.84));
  const id = nuovoId();
  await salvaFoto(id, b);
  const url = URL.createObjectURL(b);
  indirizzi.set(id, url);
  return {
    id,
    url,
    ora:
      ora ??
      (f instanceof File && Date.now() - f.lastModified > 20 * 60_000 && Date.now() - f.lastModified < 30 * 864e5
        ? `${giornoDi(new Date(f.lastModified))}T${oraDi(new Date(f.lastModified))}`
        : null),
    mime: 'image/jpeg',
    larghezza: t.width,
    altezza: t.height,
    intera: f,
  };
}
/**
 * Uno scontrino è lungo e scritto piccolo: ridotto come la foto di un piatto non si leggerebbe. Si taglia in pezzi che si sovrappongono un po'.
 * I pezzi restano su questo dispositivo e si cancellano appena è stato letto.
 */
export async function prendiScontrino(f: Blob): Promise<string[]> {
  const im = await createImageBitmap(f, { imageOrientation: 'from-image' });
  const steso = im.width > im.height;
  const k = Math.min(1, (steso ? 2048 : 1536) / im.width);
  const L = Math.round(im.width * k),
    H = Math.round(im.height * k),
    SOPRA = 160;
  const n = steso || H <= 1800 ? 1 : Math.min(6, Math.ceil((H - SOPRA) / (1500 - SOPRA)));
  const h = Math.ceil((H + SOPRA * (n - 1)) / n);
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const y = Math.min(i * (h - SOPRA), H - h);
    const t = document.createElement('canvas');
    t.width = L;
    t.height = h;
    t.getContext('2d')!.drawImage(im, 0, -y, L, H);
    const b = await new Promise<Blob>((si, no) =>
      t.toBlob(x => (x ? si(x) : no(new Error('foto'))), 'image/jpeg', 0.86),
    );
    const id = nuovoId();
    await salvaFoto(id, b);
    ids.push(id);
  }
  im.close();
  return ids;
}
const indirizzi = new Map<string, string>();
export async function urlFoto(id: string, altrimenti: (id: string) => Promise<Blob | null>): Promise<string | null> {
  const c = indirizzi.get(id);
  if (c) return c;
  let b: Blob | null | undefined = await leggiFoto(id);
  if (!b) {
    b = await altrimenti(id);
    if (b) await salvaFoto(id, b);
  }
  if (!b) return null;
  const u = URL.createObjectURL(b);
  indirizzi.set(id, u);
  return u;
}
export async function buttaFoto(ids: string[]) {
  for (const id of ids) {
    const u = indirizzi.get(id);
    if (u) {
      URL.revokeObjectURL(u);
      indirizzi.delete(id);
    }
    await togliFoto(id).catch(() => {});
  }
}
export const inB64 = (b: Blob) =>
  new Promise<string>((si, no) => {
    const r = new FileReader();
    r.onload = () => si(String(r.result).split(',')[1]);
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });
export const daB64 = (s: string, mime = 'image/jpeg') =>
  new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))], { type: mime });
