// Che cosa dice il diario di come mangi: gruppi, ripetizioni, quello che scarseggia e quello che supera. Tutto calcolato, senza modello.
// Che cosa comprare lo dice un modello: il prompt lo scrive idea.ts.
import { minuscolo } from './lingua.ts';
import type { Archivio } from './calcoli.ts';
import { giornoDi, somma, spostaGiorno } from './calcoli.ts';
import { completo, obiettivo } from './corpo.ts';
import { comeComprato, inCasa, stessaCosa, type InCasa } from './dispensa.ts';
import { allergieIn, rifDi } from './persona.ts';
import { fasciaGiorno } from './margine.ts';
import { avanzi, daSola } from './ripete.ts';
import { GRUPPI, gruppoDi, suScaffale, valoriDi, type Gruppo, type Prodotto } from './scaffale.ts';
import { NUTRIENTI, type Nutriente } from './tipi.ts';

// ---- che cosa mangi ----
/** Parole che da sole non dicono che cibo è: «petto» può essere di pollo o di tacchino. */
const GENERICHE =
  /^(petto|cosc[ea]|fesa|filetto|fettin[ea]|carne|pat[eé]|semi|burro|fiocchi|crema|formaggio|succo|olio|frutti|frutta|insalata|zuppa|piatto|barretta|bastoncini|crocchette|carne|farina|bistecca|braciol[ae]|whole|wholemeal|wholegrain|wholewheat|canned|tinned|dried|frozen|fresh|smoked|ground|minced|greek|plain|white|brown|red|green|black|sweet|olive|peanut|chicken|turkey|beef|pork|fruit|pechuga|filete|crema|queso|aceite|semillas|blanc|filet|fromage|huile|graines|griechischer)$/i;
export const nomeCorto = (n: string) =>
  n
    .split(',')[0]
    .replace(/\s*\(.*$/, '')
    .trim();
/** Pane bianco e pane di grano duro sono «pane», uova sode e fritte sono «uova». */
export function famiglia(nome: string): string {
  const c = nomeCorto(nome).toLowerCase();
  const w = c.split(/\s+/)[0];
  return GENERICHE.test(w) ? c : w.replace(/^uovo$/, 'uova');
}

export interface Cibo {
  nome: string;
  /** giorni in cui c'era */ giorni: number;
  ultimo: string;
  gruppo: Gruppo;
}
export interface Mancanza {
  k: Nutriente;
  nome: string;
  u: string;
  v: number;
  rif: number;
  /** quanto manca, da 0 a 1 */ quota: number;
  /** fra quanto e quanto, dai margini dei pasti */ min?: number;
  max?: number;
}
export interface Dieta {
  /** i giorni con pasti che si guardano, dal più vecchio */ giorni: string[];
  completi: number;
  vecchia: boolean;
  cibi: Cibo[];
  gruppi: { k: Gruppo; nome: string; quando: boolean[]; volte: number; ultimo?: string }[];
  mancano: Mancanza[];
  /** proteine e fibra, anche quando bastano */ macro: Mancanza[];
  /** quello che supera il limite consigliato; qui `quota` è di quanto */ troppo: (Mancanza & { da: string[] })[];
  /** kcal medie dei giorni completi, se sono abbastanza da dire qualcosa */ energia?: { v: number; rif: number };
}
const DA_VEDERE: Gruppo[] = [
  'cereali',
  'verdura',
  'frutta',
  'legumi',
  'pesce',
  'uova',
  'carne',
  'latticini',
  'noci',
  'salumi',
  'pronti',
  'dolci',
];
/** Quanto pesa ogni nutriente nella scelta. La vitamina D pesa poco: dal cibo arriva comunque solo in parte. */
const PESO: Partial<Record<Nutriente, number>> = {
  proteine_g: 1.6,
  fibra_g: 1.4,
  vitamina_c_mg: 0.8,
  folato_ug: 0.8,
  calcio_mg: 0.9,
  ferro_mg: 0.9,
  magnesio_mg: 0.8,
  potassio_mg: 0.9,
  zinco_mg: 0.6,
  vitamina_a_ug: 0.5,
  vitamina_d_ug: 0.45,
  vitamina_b12_ug: 0.4,
};

/**
 * Gli ultimi quattordici giorni con pasti segnati. I nutrienti si guardano a parità di calorie: così anche un giorno segnato a metà
 * dice qualcosa di vero sulla composizione, e un pasto dimenticato non diventa una carenza.
 */
export function dieta(a: Archivio, fino = giornoDi(new Date()), da?: string, quanti = 14): Dieta {
  const tutti = [
    ...new Set(
      a
        .tutte('pasto')
        .filter(p => !daSola(p.id))
        .map(p => p.d.giorno),
    ),
  ]
    .filter(g => g <= fino && (!da || g >= da))
    .sort();
  const vicini = tutti.filter(g => g > spostaGiorno(fino, -90));
  const giorni = (vicini.length >= 2 ? vicini : tutti).slice(-quanti);
  const p = a.profilo();
  const di = giorni.map(g => a.pastiDel(g).flatMap(x => x.d.voci));
  const voci = di.flat();
  const interi = giorni.filter(g => completo(a, g).si);
  const base = obiettivo(a, fino).base ?? 2200;
  const e = interi.map(g => somma(a.pastiDel(g).flatMap(x => x.d.voci)).valori.energia_kcal ?? 0).filter(Boolean);
  const mediaE = e.reduce((s, x) => s + x, 0) / e.length;
  // Quanto mangi davvero, se ci sono abbastanza giorni completi; altrimenti quanto vorresti mangiare.
  const rifE = e.length >= 3 ? mediaE : base;
  const cibi = new Map<string, Cibo>();
  di.forEach((l, i) => {
    const visti = new Set<string>();
    for (const v of l) {
      const f = famiglia(v.nome);
      if (visti.has(f)) continue;
      visti.add(f);
      const c = cibi.get(f);
      if (c) {
        c.giorni++;
        c.ultimo = giorni[i];
      } else cibi.set(f, { nome: f, giorni: 1, ultimo: giorni[i], gruppo: gruppoDi(v.nome) });
    }
  });
  const gruppi = DA_VEDERE.map(k => {
    const quando = di.map(l => l.some(v => gruppoDi(v.nome) === k));
    const u = quando.lastIndexOf(true);
    return {
      k,
      nome: GRUPPI.find(g => g.k === k)!.nome,
      quando,
      volte: quando.filter(Boolean).length,
      ultimo: u >= 0 ? giorni[u] : undefined,
    };
  });
  const segnati = giorni.flatMap(g => a.pastiDel(g).map(x => x.d));
  const fra = (k: Nutriente, v: number) => {
    const f = fasciaGiorno(segnati, k);
    return f ? { min: (v * f.min) / f.val, max: (v * f.max) / f.val } : {};
  };
  const tutti_ = NUTRIENTI.flatMap(n => {
    const rif = n.k === 'proteine_g' ? (p.proteine_g ?? 100) : rifDi(n.k, p);
    if (!rif || n.k === 'sodio_mg' || !PESO[n.k]) return [];
    let q = 0,
      kcal = 0,
      tot = 0;
    for (const v of voci) {
      const e = ((v.per100.energia_kcal ?? 0) * v.grammi) / 100;
      tot += e;
      const x = v.per100[n.k];
      if (x != null) {
        q += (x * v.grammi) / 100;
        kcal += e;
      }
    }
    if (kcal < 800 || kcal < tot * 0.5) return [];
    const v = (q / kcal) * rifE;
    const quota = Math.max(0, 1 - v / rif);
    return [{ k: n.k, nome: n.nome, u: n.u, v, rif, quota, ...fra(n.k, v) }];
  });
  // Manca se non ci si arriva neanche con il massimo del margine.
  const mancano = tutti_
    .filter(m => m.quota > 0.1 && (m.max ?? 0) < m.rif)
    .sort((x, y) => y.quota * PESO[y.k]! - x.quota * PESO[x.k]!);
  // I tetti: 2 g di sodio al giorno, 10% di energia dai grassi saturi, 15% dagli zuccheri (LARN). Il sale aggiunto a mano spesso non è segnato, quindi il sodio vero è di più.
  const TETTI: [Nutriente, number][] = [
    ['sodio_mg', 2000],
    ['saturi_g', (rifE * 0.1) / 9],
    ['zuccheri_g', (rifE * 0.15) / 4],
  ];
  const troppo = TETTI.flatMap(([k, rif]) => {
    let q = 0,
      kcal = 0,
      tot = 0;
    const per = new Map<string, number>();
    for (const v of voci) {
      const e = ((v.per100.energia_kcal ?? 0) * v.grammi) / 100;
      tot += e;
      const x = v.per100[k];
      if (x == null) continue;
      const y = (x * v.grammi) / 100;
      q += y;
      kcal += e;
      per.set(famiglia(v.nome), (per.get(famiglia(v.nome)) ?? 0) + y);
    }
    if (kcal < 800 || kcal < tot * 0.6 || giorni.length < 3) return [];
    const v = (q / kcal) * rifE;
    const n = NUTRIENTI.find(x => x.k === k)!;
    return v > rif * 1.1
      ? [
          {
            k,
            nome: n.nome,
            u: n.u,
            v,
            rif,
            quota: v / rif - 1,
            ...fra(k, v),
            da: [...per]
              .sort((x, y) => y[1] - x[1])
              .slice(0, 2)
              .map(x => x[0]),
          },
        ]
      : [];
  }).sort((x, y) => y.quota - x.quota);
  return {
    troppo,
    giorni,
    completi: interi.length,
    vecchia: giorni.length > 0 && giorni.at(-1)! < spostaGiorno(fino, -21),
    cibi: [...cibi.values()].sort((x, y) => y.giorni - x.giorni || y.ultimo.localeCompare(x.ultimo)),
    gruppi,
    mancano,
    macro: tutti_.filter(m => m.k === 'proteine_g' || m.k === 'fibra_g'),
    ...(e.length >= 3 ? { energia: { v: mediaE, rif: base } } : {}),
  };
}
/** Quello che torna quasi ogni giorno, senza contare condimenti e bevande. */
export const ripetuti = (d: Dieta, quota = 0.4) =>
  d.cibi.filter(
    c => c.giorni >= Math.max(3, d.giorni.length * quota) && !['condimenti', 'bevande', 'altro'].includes(c.gruppo),
  );

// ---- che cosa non va proposto ----
/** Da «non mangia pesce» o «è allergico alle noci» scritto fra i ricordi: vale più di qualunque carenza. */
const DIETE: [RegExp, (p: Cibi) => boolean][] = [
  [/vegan/, p => ['pesce', 'carne', 'uova', 'latticini'].includes(p.gruppo)],
  [/vegetarian/, p => ['pesce', 'carne'].includes(p.gruppo)],
  [
    /celiac|glutine/,
    p => /avena|\bpan[ei]\b|\bpasta|farro|cous|orzo|\bpizz/i.test(p.nome) && !/senza glutine/i.test(p.nome),
  ],
];
const NEGA =
  /\bnon (?:mi |gli |le |ci )?(?:piac|mangi|bev|vuol|voglio|toller|sopport|pu[òo]|posso|digeri|am[ao]\b)|(?<!non (?:è|sono|ha|ho) )(?:allerg|intoller)|\bodi[ao]\b|\bevit|schif|detest/;
type Cibi = Pick<Prodotto, 'id' | 'nome' | 'gruppo' | 'e'>;
export function escluso(a: Archivio, p: Cibi): boolean {
  if (a.prendi('scarto', p.id) || allergieIn(a.profilo(), p.nome).length) return true;
  for (const r of a.tutte('ricordo')) {
    const t = r.d.testo.toLowerCase();
    if (DIETE.some(([q, f]) => q.test(t) && f(p))) return true;
    if (!NEGA.test(t)) continue;
    if (p.e.test(t)) return true;
    const g = GRUPPI.find(x => x.k === p.gruppo)!;
    const parola: Partial<Record<Gruppo, RegExp>> = {
      pesce: /pesce/,
      legumi: /legum/,
      carne: /\bcarne/,
      latticini: /lattic|lattosio|latte e deriv/,
      noci: /frutta secca|noci|arachid/,
      verdura: /verdur/,
      frutta: /\bfrutta\b(?! secca)/,
      uova: /\buov/,
    };
    if (parola[g.k]?.test(t)) return true;
  }
  return false;
}

const nf = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
const num = (x: number) => nf.format(x >= 10 ? Math.round(x) : x);
const quasi = (m: Mancanza) => (m.max ? `${num(m.min!)}-${num(m.max)}` : num(m.v));
// ---- quanto costa ----
export interface Soldi {
  totale: number;
  volte: number;
  /** quanto costano 25 g di proteine, da quello che si è pagato davvero */ proteine: { nome: string; euro: number }[];
}
/** Gli ultimi trenta giorni, solo da ciò che ha un prezzo. Senza prezzi non c'è niente da dire. */
export function soldi(a: Archivio, adesso = new Date()): Soldi | null {
  const oggi = giornoDi(adesso);
  const l = a
    .tutte('dispensa')
    .map(r => r.d)
    .filter(d => d.prezzo && d.giorno <= oggi && d.giorno > spostaGiorno(oggi, -30));
  if (!l.length) return null;
  const alimenti = a.tutte('alimento');
  const per = new Map<string, { nome: string; euro: number; q: string }>();
  for (const d of l) {
    // Il peso deve essere quello vero: su una confezione supposta il conto non direbbe niente.
    if (d.circa || !d.grammi) continue;
    const s = suScaffale(d.nome);
    const v = s
      ? valoriDi(s)
      : alimenti.find(x => stessaCosa(d.nome, x.d.nome) && comeComprato(x.d.nome, 100) === 100)?.d.per100;
    const g = ((v?.proteine_g ?? 0) * d.grammi) / 100; // Solo ciò che si compra per le proteine: pasta e pane ne costano poche, ma portano soprattutto altro.
    if ((v?.proteine_g ?? 0) < 3 || g < 5 || (v!.proteine_g! * 4) / (v!.energia_kcal || 1) < 0.2) continue;
    const k = famiglia(d.nome),
      q = d.giorno + d.ora,
      c = per.get(k);
    if (!c || q > c.q) per.set(k, { nome: nomeCorto(d.nome), euro: (d.prezzo! / g) * 25, q });
  }
  return {
    totale: l.reduce((s, d) => s + d.prezzo!, 0),
    volte: new Set(l.map(d => d.scontrino ?? d.giorno)).size,
    proteine: [...per.values()].sort((x, y) => x.euro - y.euro).map(({ nome, euro }) => ({ nome, euro })),
  };
}

export interface Spesa {
  dieta: Dieta;
  casa: InCasa[];
  ripetuti: Cibo[];
}
export function spesa(a: Archivio, adesso = new Date()): Spesa {
  const d = dieta(a, giornoDi(adesso));
  return { dieta: d, casa: inCasa(a, adesso), ripetuti: ripetuti(d) };
}

/** I gruppi di cui vale la pena dire che mancano. */
const SANI = new Set<Gruppo>(['cereali', 'verdura', 'frutta', 'legumi', 'pesce', 'latticini', 'uova', 'carne', 'noci']);
const lista = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);
/** Per il cervello e per gli agenti: poche righe, con scritto quanto fidarsi. */
export function spesaParole(a: Archivio, adesso = new Date()): string {
  const s = spesa(a, adesso);
  // Chi ha appena fatto la spesa e non ha ancora segnato un pasto ha già qualcosa in casa di cui parlare.
  if (!s.dieta.giorni.length && !s.casa.length) return '';
  const vecchio = s.dieta.vecchia ? ` (ma l'ultimo giorno segnato è il ${s.dieta.giorni.at(-1)})` : '';
  return [
    s.dieta.giorni.length &&
      s.dieta.mancano.length &&
      `Gli manca di più: ${lista(s.dieta.mancano.slice(0, 5).map(m => `${minuscolo(m.nome)} ${quasi(m)} di ${num(m.rif)} ${m.u}`))}, contando ${s.dieta.giorni.length} giorni segnati${vecchio}.`,
    s.dieta.troppo.length &&
      `Supera il consigliato: ${lista(s.dieta.troppo.map(m => `${minuscolo(m.nome)} ${quasi(m)} ${m.u} con un tetto di ${num(m.rif)}, soprattutto da ${lista(m.da)}`))}.`,
    avanzi(a, giornoDi(adesso)).length &&
      `Avanzi già pronti, da proporre per primi: ${lista(avanzi(a, giornoDi(adesso)).map(x => `${x.d.titolo} (${x.d.porzioni} ${x.d.porzioni === 1 ? 'porzione' : 'porzioni'})`))}.`,
    s.ripetuti.length &&
      `Ripete molto: ${lista(s.ripetuti.slice(0, 6).map(c => `${c.nome} (${c.giorni} giorni su ${s.dieta.giorni.length})`))}.`,
    s.dieta.giorni.length &&
      s.dieta.gruppi.some(g => !g.volte && SANI.has(g.k)) &&
      `Mai segnati in questi giorni: ${lista(s.dieta.gruppi.filter(g => !g.volte && SANI.has(g.k)).map(g => g.nome.toLowerCase()))}.`,
    s.casa.length &&
      `Forse in casa (indicativo, può essere già finito): ${lista(s.casa.map(c => `${c.d.nome.toLowerCase()}${c.dice === 'c’è' ? '' : ` (${c.dice})`}`))}.`,
    s.casa.some(c => c.presto) &&
      `Da usare per primi, sono freschi e stanno per scadere: ${lista(s.casa.filter(c => c.presto).map(c => c.d.nome.toLowerCase()))}.`,
  ]
    .filter(Boolean)
    .join('\n');
}
