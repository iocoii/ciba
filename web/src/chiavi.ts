// Dove stanno le chiavi API. Sul telefono le cifra il guscio; aperta da un link, restano nell'archivio di questo browser.
// Come sul telefono, una chiave parte solo verso l'indirizzo con cui è stata salvata.
import type { Http } from '../../nucleo/motori.ts';
import { httpMotori, nativo, telefono } from './guscio.ts';
import { soloWeb } from './vetrina.ts';
import { leggiCosa, salvaCosa } from './memoria.ts';

type Chiavi = Record<string, { chiave: string; host: string }>;
const leggi = async () => (await leggiCosa<Chiavi>('chiavi')) ?? {};
const host = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return '';
  }
};
export async function chiaveQui(r: {
  id: string;
  base?: string;
  chiave?: string;
  togli?: boolean;
}): Promise<{ coda: string }> {
  if (telefono) return nativo('chiave', r);
  const l = await leggi();
  if (r.togli) delete l[r.id];
  else if (r.chiave) {
    if (!r.base?.startsWith('https://')) throw new Error('L’indirizzo deve cominciare con https://');
    l[r.id] = { chiave: r.chiave.trim(), host: host(r.base) };
  } else if (l[r.id] && r.base && host(r.base) !== l[r.id].host)
    throw new Error('Con un indirizzo diverso serve la sua chiave.');
  if (r.togli || r.chiave) await salvaCosa('chiavi', l);
  return { coda: l[r.id]?.chiave.slice(-4) ?? '' };
}
/** Mette la chiave al posto del segnaposto, all'ultimo momento. */
async function conChiave(url: string, h: Record<string, string> = {}) {
  const l = await leggi();
  const x = Object.fromEntries(
    Object.entries(h).map(([k, v]) => [
      k,
      v.replace(/\{\{CHIAVE:([^}]+)\}\}/g, (_, id: string) => (l[id]?.host === host(url) ? l[id].chiave : '')),
    ]),
  );
  // Anthropic risponde ai browser solo con questa intestazione.
  if (x['x-api-key']) x['anthropic-dangerous-direct-browser-access'] = 'true';
  return x;
}
export const httpQui: Http = async r =>
  httpMotori(soloWeb ? { ...r, intestazioni: await conChiave(r.url, r.intestazioni) } : r);
