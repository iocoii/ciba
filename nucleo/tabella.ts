// I valori del modello confrontati con la tabella CIQUAL 2020 (Anses): 3.000 alimenti generici, 19 nutrienti.
// Il nome trova i candidati, le calorie confermano che è davvero lo stesso alimento. Senza conferma non si tocca niente.
import type { Alimento, Nutriente, Valori } from './tipi.ts';
import { energiaDaMacro } from './calcoli.ts';

export interface DatiTabella {
  chiavi: string[];
  righe: (number | string | null)[][];
}
interface Voce {
  codice: number;
  nome: string;
  per100: Valori;
  en: Set<string>;
  it: Set<string> | null;
  primaEn: string;
}
export interface Tabella {
  voci: Voce[];
  peso: Map<string, number>;
}

const VUOTE = new Set(
  'di del della dello dei degli delle da al alla allo ai agli alle con senza in e o il la lo i gli le un una per a of the with without and or in from for not type average food any all kind prepacked commercial homemade comune generico generica bianco white plain medio media'.split(
    ' ',
  ),
);
const RADICE: Record<string, string> = {
  cotta: 'cotto',
  cotte: 'cotto',
  cotti: 'cotto',
  bollito: 'cotto',
  bollita: 'cotto',
  bolliti: 'cotto',
  lessa: 'cotto',
  lesso: 'cotto',
  cruda: 'crudo',
  crude: 'crudo',
  crudi: 'crudo',
  secca: 'secco',
  secchi: 'secco',
  secche: 'secco',
  boiled: 'cooked',
  dried: 'dry',
  drained: 'drained',
  yoghurt: 'yogurt',
  unsalted: '',
  salted: '',
  fried: 'fried',
  roasted: 'roasted',
  grilled: 'grilled',
};
const parole = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9%]+/)
      .map(w => RADICE[w] ?? w)
      .map(w => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w))
      .filter(w => w.length > 1 && !VUOTE.has(w)),
  );
export function apriTabella(d: DatiTabella): Tabella {
  const voci = d.righe.map(r => {
    const per100: Valori = {};
    d.chiavi.forEach((k, i) => {
      const v = r[i + 3];
      if (typeof v === 'number') per100[k as Nutriente] = v;
    });
    const en = parole(String(r[1]));
    return {
      codice: Number(r[0]),
      nome: String(r[1]),
      per100,
      en,
      it: r[2] ? parole(String(r[2])) : null,
      primaEn: [...en][0] ?? '',
    };
  });
  const n = new Map<string, number>();
  for (const v of voci) for (const w of new Set([...v.en, ...(v.it ?? [])])) n.set(w, (n.get(w) ?? 0) + 1);
  return { voci, peso: new Map([...n].map(([w, q]) => [w, Math.log(1 + voci.length / q)])) };
}
const simile = (t: Tabella, a: Set<string>, b: Set<string>) => {
  let c = 0,
    tot = 0;
  for (const w of new Set([...a, ...b])) {
    const p = t.peso.get(w) ?? 6;
    tot += p;
    if (a.has(w) && b.has(w)) c += p;
  }
  return tot ? c / tot : 0;
};

/** Salato e senza sale hanno quasi lo stesso nome e le stesse calorie, ma cento volte il sodio: qui si guarda prima di togliere le parole. */
const sale = (s: string): boolean | null =>
  /senza sale|\bunsalted|no (?:added )?salt|without (?:added )?salt|insipid/i.test(s)
    ? false
    : /\bsalat[oaie]\b|\bcon sale|\bsalted|with salt|salamoia|\bbrine/i.test(s)
      ? true
      : null;
const SENZA_GLUTINE = /senza glutine|gluten.?free/i;
const contrario = (chiesto: string, v: Voce) => {
  const a = sale(chiesto),
    b = sale(v.nome);
  return (a != null && b != null && a !== b) || (SENZA_GLUTINE.test(v.nome) && !SENZA_GLUTINE.test(chiesto));
};

export interface Riscontro {
  codice: number;
  nome: string;
  per100: Valori;
  punti: number;
  /** le calorie e i macro tornano: è lo stesso alimento */ conferma: boolean;
}
/** Il riscontro migliore per un alimento: `en` è il nome inglese generico scritto dal modello. */
export function cerca(t: Tabella, nome: string, en: string | undefined, valori: Valori): Riscontro | null {
  const pi = parole(nome),
    pe = en ? parole(en) : null;
  const chiesto = `${nome} ${en ?? ''}`;
  // Il nome intero uguale vince su qualunque somiglianza.
  const uguale = en ? t.voci.filter(v => v.nome.toLowerCase() === en.trim().toLowerCase()) : [];
  const l = (uguale.length ? uguale : t.voci.filter(v => !contrario(chiesto, v)))
    .map(v => ({ v, p: Math.max(v.it ? simile(t, pi, v.it) : 0, pe ? simile(t, pe, v.en) : 0) }))
    .filter(x => x.p >= 0.45)
    .sort((x, y) => y.p - x.p)
    .slice(0, 12);
  if (!l.length) return null;
  const e = valori.energia_kcal ?? energiaDaMacro(valori);
  if (e == null) return { ...dati(l[0].v), punti: l[0].p, conferma: l[0].p >= 0.8 };
  // Fra i candidati simili per nome vince quello con le calorie più vicine.
  const s = (v: Voce) => Math.abs(v.per100.energia_kcal! - e) / Math.max(40, e, v.per100.energia_kcal!);
  const buoni = l.filter(x => x.p >= l[0].p - 0.25);
  const m = buoni.map(x => ({ ...x, s: s(x.v) })).sort((x, y) => x.s - x.p * 0.3 - (y.s - y.p * 0.3))[0];
  const vicino = (k: 'proteine_g' | 'carboidrati_g' | 'grassi_g') => {
    const a = valori[k],
      b = m.v.per100[k];
    return a == null || b == null || Math.abs(a - b) <= Math.max(3.5, 0.35 * Math.max(a, b));
  };
  return {
    ...dati(m.v),
    punti: m.p,
    conferma: m.s <= 0.18 && vicino('proteine_g') && vicino('carboidrati_g') && vicino('grassi_g'),
  };
}
const dati = (v: Voce) => ({ codice: v.codice, nome: v.nome, per100: v.per100 });

/** Un alimento stimato dal modello, dopo il confronto. Etichette e correzioni tue non si toccano mai. */
export function verifica(t: Tabella, a: Alimento, en?: string): Alimento {
  if (a.fonte !== 'stima' && a.fonte !== 'json') return a;
  const r = cerca(t, a.nome, en, a.per100);
  if (!r) return a;
  const { dubbio, ...x } = a;
  const di = (esito: 'usata' | 'vicina' | 'diversa') => ({ codice: r.codice, nome: r.nome, esito });
  // Stesso nome e stessi numeri: valgono quelli della tabella. Nome solo simile: confermano la stima e riempiono quello che manca.
  if (r.conferma)
    return r.punti >= 0.75
      ? { ...x, per100: { ...a.per100, ...r.per100 }, fonte: 'catalogo', tabella: di('usata') }
      : { ...a, per100: { ...r.per100, ...a.per100 }, tabella: di('vicina') };
  return r.punti >= 0.8 ? { ...x, ...(dubbio ? { dubbio } : {}), tabella: di('diversa') } : a;
}
export const daTabella = (t: Tabella, codice: number) => {
  const v = t.voci.find(x => x.codice === codice);
  return v ? dati(v) : null;
};
