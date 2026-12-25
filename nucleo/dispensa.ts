// Che cosa c'è forse in casa. Niente inventario da tenere aggiornato: si dice che cosa si è comprato solo se si ha voglia,
// quello che si mangia si scala da solo, e il resto sparisce dopo qualche giorno. Il risultato è un indizio e si presenta come tale.
import { inItaliano, LINGUA } from './lingua.ts';
import type { Archivio } from './calcoli.ts';
import { dataDi, giornoDi, oraDi, spostaGiorno } from './calcoli.ts';
import { completo } from './corpo.ts';
import { DURA, GRUPPI, gruppoDi, suScaffale, type Gruppo } from './scaffale.ts';
import type { Comprato, Riga } from './tipi.ts';

const VUOTE = new Set(
  'di del della dello dei degli delle da al alla allo ai agli alle con senza in e o il la lo i gli le un una uno po poco fresco fresca freschi fresche surgelato surgelata surgelati surgelate scatola busta confezione pacco pacchi vasetto barattolo sgocciolato sgocciolata sgocciolati sgocciolate cotto cotta cotti cotte crudo cruda crudi crude secco secca secchi secche sode sodo fritto fritta fritti fritte bollito bollita bolliti bollite grigliato grigliata grattugiato grattugiata naturale comune intero intera'.split(
    ' ',
  ),
);
const radice = (w: string) => (/^pesc(a|he)$/.test(w) ? 'pesk' : w.replace(/(?:h[ei]|[aeio]{1,2})$/, '')) || w;
export const parole = (s: string) =>
  inItaliano(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 1 && !VUOTE.has(w))
    .map(radice);
/** «uova» comprate e «uova fritte» mangiate sono la stessa cosa; «pollo» e «crocchette di pollo» no, perché stanno in gruppi diversi. */
export function stessaCosa(comprato: string, mangiato: string): boolean {
  if (gruppoDi(comprato) !== gruppoDi(mangiato)) return false;
  const a = parole(comprato),
    b = parole(mangiato);
  if (!a.length || !b.length) return comprato.toLowerCase() === mangiato.toLowerCase();
  const sa = new Set(a),
    sb = new Set(b);
  return a.every(w => sb.has(w)) || b.every(w => sa.has(w));
}
/** Da come è nel piatto a come era nella busta: la pasta cotta pesa il doppio, la carne cotta di meno. */
export function comeComprato(nome: string, grammi: number): number {
  const n = inItaliano(nome).toLowerCase();
  if (!/cott|bollit|grigli|piastra|arrost|fritt|forno|padella|less[oai]/.test(n)) return grammi;
  if (/\bpasta|spaghett|penne/.test(n)) return grammi / 2.3;
  if (/\bris[oi]|farro|orzo|cous|quinoa/.test(n)) return grammi / 2.6;
  const g = gruppoDi(n);
  return g === 'carne' || (g === 'pesce' && !/tonn|scatola/.test(n))
    ? grammi * 1.35
    : g === 'verdura'
      ? grammi * 1.1
      : grammi;
}

const ETTI: Partial<Record<Gruppo, number>> = {
  cereali: 500,
  verdura: 500,
  frutta: 800,
  legumi: 240,
  pesce: 160,
  carne: 400,
  uova: 360,
  latticini: 250,
  noci: 200,
  salumi: 120,
  pronti: 400,
  dolci: 250,
  condimenti: 400,
  bevande: 1000,
  altro: 300,
};
/** Riempie quello che non è stato detto: quanto pesa una confezione normale e per quanti giorni ha senso crederci. */
export function compra(
  nome: string,
  giorno: string,
  ora: string,
  x: { grammi?: number; dura?: number; prezzo?: number; negozio?: string; scontrino?: string } = {},
): Comprato {
  const s = suScaffale(nome);
  const g = gruppoDi(nome);
  const surgelato = /surgelat|freezer|congelat/i.test(nome);
  const scatola = /scatol|barattol|vasett/i.test(nome);
  const conserva = g === 'pesce' && /tonn|sgombr|sardin|alic|acciug/i.test(nome);
  const pasta = g === 'cereali' && !/\bpan[ei]\b|piadin|gnocch|focacc/i.test(nome);
  const dura =
    x.dura ??
    (surgelato || scatola || conserva || pasta
      ? 30
      : s
        ? DURA[s.dove]
        : g === 'cereali'
          ? 5
          : GRUPPI.find(y => y.k === g)!.dura);
  return {
    nome: nome.trim(),
    giorno,
    ora,
    ...(x.grammi && x.grammi > 0
      ? { grammi: Math.round(x.grammi) }
      : { grammi: s?.conf ?? ETTI[g] ?? 300, circa: true }),
    dura: Math.max(1, Math.min(60, Math.round(dura))),
    ...(x.prezzo && x.prezzo > 0 ? { prezzo: Math.round(x.prezzo * 100) / 100 } : {}),
    ...(x.negozio ? { negozio: x.negozio } : {}),
    ...(x.scontrino ? { scontrino: x.scontrino } : {}),
  };
}

/** «pane, 6 uova e due scatole di tonno» → quattro righe pulite, senza chiamare nessun modello. */
const NUMERI: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  due: 2,
  tre: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  dieci: 10,
  dodici: 12,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  dos: 2,
  tres: 3,
  cuatro: 4,
  zwei: 2,
  drei: 3,
  vier: 4,
  deux: 2,
  trois: 3,
  quatre: 4,
};
const PEZZO: [RegExp, number][] = [
  [/\buov/, 60],
  [/banan/, 150],
  [/aranc/, 220],
  [/\bmel[ae]\b|\bper[ae]\b/, 190],
  [/clementin|mandarin/, 80],
  [/kiwi/, 90],
  [/mozzarell/, 125],
  [/patat/, 180],
  [/zucchin/, 200],
  [/carot/, 90],
  [/tonno|sgombr|sardin/, 80],
  [/panin[oi]|rosett/, 80],
];
export function leggiSpesa(testo: string): { nome: string; grammi?: number }[] {
  const t0 = testo
    .replace(/\bmezz[oa] (?:chilo|kg)\b/gi, '500 g')
    .replace(/\bmezz[oa] litro\b/gi, '500 ml')
    .replace(
      /\b(un|uno|una|due|tre|quattro|cinque|sei|sette|otto) (chil[oi]|kg|ett[oi]|litr[oi])\b(?: e mezzo)?/gi,
      (m, n: string, u: string) => `${NUMERI[n.toLowerCase()] + (/mezzo/.test(m) ? 0.5 : 0)} ${u}`,
    );
  return t0.split(LINGUA === 'it' ? /[\n;,]+|\s+e\s+(?!basta)/i : /[\n;,]+|\s+(?:and|y|und|et)\s+/i).flatMap(p => {
    let t = p
      .trim()
      .replace(/^[-•*]\s*/, '')
      .replace(/^(?:ho\s+)?(?:comprato|preso)\s+/i, '')
      .replace(/^(?:il|lo|la|i|gli|le|del|dello|della|dei|degli|delle|l['’]|dell['’])\s*(?=\S)/i, m =>
        /['’]$/.test(m.trim()) || /\s$/.test(m) ? '' : m,
      );
    let grammi: number | undefined;
    let n = 1;
    const q = /(\d+(?:[.,]\d+)?)\s*(kg|chil[oi]|hg|ett[oi]|g|gr|grammi|l|litr[oi]|ml|cl)\b\.?\s*(?:d[i’']\s*)?/i.exec(
      t,
    );
    if (q) {
      const v = Number(q[1].replace(',', '.')),
        u = q[2].toLowerCase();
      grammi = v * (/^(kg|chil|l$|litr)/.test(u) ? 1000 : /^(hg|ett)/.test(u) ? 100 : u === 'cl' ? 10 : 1);
      t = (t.slice(0, q.index) + t.slice(q.index + q[0].length)).trim();
    }
    const c =
      /^(\d+|un|uno|una|due|tre|quattro|cinque|sei|sette|otto|dieci|dodici|one|two|three|four|five|six|dos|tres|cuatro|zwei|drei|vier|deux|trois|quatre)\s+(?:x\s*)?/i.exec(
        t,
      );
    if (c) {
      n = NUMERI[c[1].toLowerCase()] ?? Number(c[1]);
      t = t.slice(c[0].length);
    }
    const conf =
      /^(scatol[ae]|scatolett[ae]|confezion[ei]|pacch[io]|pacco|bust[ae]|barattol[oi]|vasett[oi]|bottigli[ae])\s+(?:d[i’']\s*)?/i.exec(
        t,
      );
    if (conf) t = t.slice(conf[0].length);
    t = t
      .replace(/^d[i’']\s+/i, '')
      .replace(/\s+/g, ' ')
      .replace(/[.!]+$/, '')
      .trim();
    if (t.length < 2 || t.length > 60) return [];
    if (n > 60) n = 1;
    const s = suScaffale(t);
    const pezzo = PEZZO.find(([r]) => r.test(inItaliano(t).toLowerCase()))?.[1];
    if (grammi) grammi *= n;
    else if (n > 1 || (c && !conf && pezzo))
      grammi =
        conf || !pezzo ? n * (/tonno|sgombr|sardin/i.test(t) ? 80 : (s?.conf ?? ETTI[gruppoDi(t)] ?? 300)) : n * pezzo;
    return [{ nome: t.charAt(0).toUpperCase() + t.slice(1), ...(grammi ? { grammi: Math.round(grammi) } : {}) }];
  });
}

export interface InCasa {
  id: string;
  d: Comprato;
  /** 0–1: quanto ci si può credere */ certo: number;
  dice: 'c’è' | 'forse c’è' | 'forse finito';
  mangiati: number;
  /** giorni dalla spesa */ eta: number;
  /** ancora questi giorni e poi sparisce */ resta: number;
  /** roba fresca agli ultimi giorni: conviene usarla prima del resto */ presto: boolean;
  gruppo: Gruppo;
}
/**
 * Quello che si può ancora credere di avere. La fiducia scende in tre modi: si è mangiato, è passato tempo, e ci sono stati giorni
 * senza pasti segnati, in cui può essere finito senza che nessuno lo sappia. Sotto zero, o scaduti i giorni, la riga sparisce.
 */
export function inCasa(a: Archivio, adesso = new Date()): InCasa[] {
  const oggi = giornoDi(adesso),
    ora = oraDi(adesso);
  const righe = a
    .tutte('dispensa')
    .filter(r => !r.d.finito && r.d.giorno <= oggi && r.d.giorno > spostaGiorno(oggi, -61))
    .sort((x, y) => (x.d.giorno + x.d.ora).localeCompare(y.d.giorno + y.d.ora));
  if (!righe.length) return [];
  const eta = (r: Riga<'dispensa'>) => Math.round((dataDi(oggi).getTime() - dataDi(r.d.giorno).getTime()) / 864e5);
  const vive = righe.filter(r => eta(r) < r.d.dura);
  if (!vive.length) return [];
  const usati = new Map<string, number>();
  const primo = vive[0].d.giorno;
  // Ogni boccone si toglie una volta sola, dalla spesa più vecchia che ne ha ancora.
  for (let g = primo; g <= oggi; g = spostaGiorno(g, 1))
    for (const p of a.pastiDel(g))
      for (const v of p.d.voci) {
        let q = comeComprato(v.nome, v.grammi);
        const l = vive.filter(r => r.d.giorno + r.d.ora <= p.d.giorno + p.d.ora && stessaCosa(r.d.nome, v.nome));
        l.forEach((r, i) => {
          if (q <= 0) return;
          const c = usati.get(r.id) ?? 0;
          const spazio = i === l.length - 1 ? q : Math.max(0, (r.d.grammi ?? 300) - c);
          const m = Math.min(q, spazio);
          usati.set(r.id, c + m);
          q -= m;
        });
      }
  return vive
    .flatMap(r => {
      const e = eta(r);
      const mangiati = Math.round(usati.get(r.id) ?? 0);
      const frazione = 1 - mangiati / (r.d.grammi ?? 300);
      if (frazione <= 0.06) return [];
      let vuoti = 0,
        passati = 0;
      for (let g = r.d.giorno; g < oggi; g = spostaGiorno(g, 1)) {
        passati++;
        if (!completo(a, g).si) vuoti++;
      }
      const certo =
        Math.min(1, frazione * 1.25) *
        (1 - 0.7 * (e / r.d.dura)) *
        (1 - 0.3 * (passati ? vuoti / passati : 0) * Math.min(1, passati / 4)) *
        (r.d.circa ? 0.95 : 1);
      return [
        {
          id: r.id,
          d: r.d,
          certo,
          dice: certo >= 0.6 ? ('c’è' as const) : certo >= 0.32 ? ('forse c’è' as const) : ('forse finito' as const),
          mangiati,
          eta: e,
          resta: r.d.dura - e,
          presto: r.d.dura <= 14 && r.d.dura - e <= 3 && e > 0 && certo >= 0.15,
          gruppo: gruppoDi(r.d.nome),
        },
      ];
    })
    .sort((x, y) => y.certo - x.certo || x.d.nome.localeCompare(y.d.nome));
}
