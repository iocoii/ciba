// Che cosa conviene comprare: parte da quello che manca, da quello che mangi già e da quello che ripeti troppo.
// Tutto calcolato qui, senza modello: c'è sempre, anche senza rete, e a parità di dati dice sempre la stessa cosa.
import { minuscolo } from './lingua.ts';
import type { Archivio } from './calcoli.ts';
import { dataDi, giornoDi, somma, spostaGiorno } from './calcoli.ts';
import { completo, obiettivo } from './corpo.ts';
import { comeComprato, inCasa, stessaCosa, type InCasa } from './dispensa.ts';
import { allergieIn, rifDi } from './persona.ts';
import { avanzi, daSola } from './ripete.ts';
import { GRUPPI, gruppoDi, SCAFFALE, suScaffale, valoriDi, type Gruppo, type Prodotto } from './scaffale.ts';
import { NUTRIENTI, type Comprato, type Nutriente } from './tipi.ts';

// ---- che cosa mangi ----
/** Parole che da sole non dicono che cibo è: «petto» può essere di pollo o di tacchino. */
const GENERICHE =
  /^(petto|cosc[ea]|fesa|filetto|fettin[ea]|carne|pat[eé]|semi|burro|fiocchi|crema|formaggio|succo|olio|frutti|frutta|insalata|zuppa|piatto|barretta|bastoncini|crocchette|carne|farina|bistecca|braciol[ae])$/i;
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
    return [{ k: n.k, nome: n.nome, u: n.u, v, rif, quota }];
  });
  const mancano = tutti_.filter(m => m.quota > 0.1).sort((x, y) => y.quota * PESO[y.k]! - x.quota * PESO[x.k]!);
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
const DIETE: [RegExp, (p: Prodotto) => boolean][] = [
  [/vegan/, p => ['pesce', 'carne', 'uova', 'latticini'].includes(p.gruppo)],
  [/vegetarian/, p => ['pesce', 'carne'].includes(p.gruppo)],
  [/celiac|glutine/, p => ['avena', 'pane-integrale', 'pasta-integrale', 'farro', 'couscous'].includes(p.id)],
];
const NEGA =
  /\bnon (?:mi |gli |le |ci )?(?:piac|mangi|bev|vuol|voglio|toller|sopport|pu[òo]|posso|digeri|am[ao]\b)|(?<!non (?:è|sono|ha|ho) )(?:allerg|intoller)|\bodi[ao]\b|\bevit|schif|detest/;
export function escluso(a: Archivio, p: Prodotto): boolean {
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

// ---- i consigli ----
export interface Consiglio {
  p: Prodotto;
  punti: number;
  /** quello che porta di più fra le cose che mancano, per una porzione */ porta: {
    k: Nutriente;
    nome: string;
    q: number;
    u: string;
    quota: number;
  }[];
  come: string;
  /** l'ultima volta che è nel diario */ ultima?: string;
  perche: string;
}
/** Quanti giorni su sette conviene trovare ogni gruppo: serve solo a pesare la varietà. */
const SPESSO: Partial<Record<Gruppo, number>> = {
  cereali: 7,
  verdura: 7,
  frutta: 7,
  legumi: 3,
  pesce: 2.5,
  latticini: 6,
  uova: 3,
  carne: 3,
  noci: 4,
};
const seme = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
};
const nf = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
const num = (x: number) => nf.format(x >= 10 ? Math.round(x) : x);
const lunedi = (g: string) => spostaGiorno(g, -((dataDi(g).getDay() + 6) % 7));

/**
 * Sceglie uno alla volta: dopo ogni scelta quella mancanza pesa meno e il suo gruppo pure, così la lista copre cose diverse
 * invece di proporre sei tipi di legumi. Stessa lista per tutta la settimana, poi cambia un po' anche a parità di dati.
 */
export function consigli(
  a: Archivio,
  adesso = new Date(),
  quanti = 8,
  d = dieta(a, giornoDi(adesso)),
  casa: InCasa[] = inCasa(a, adesso),
): Consiglio[] {
  const oggi = giornoDi(adesso),
    mese = adesso.getMonth() + 1,
    sett = lunedi(oggi);
  const n = d.giorni.length;
  const abituali = d.cibi.map(c => c.nome).join(' | ');
  const voci: { nome: string; g: string }[] = [];
  for (const p of a.tutte('pasto'))
    if (p.d.giorno <= oggi) for (const v of p.d.voci) voci.push({ nome: v.nome.toLowerCase(), g: p.d.giorno });
  const resta = new Map(d.mancano.map(m => [m.k, m.quota]));
  const fame = d.energia ? Math.max(0, 1 - d.energia.v / d.energia.rif) : 0;
  const presi = new Map<Gruppo, number>();
  const cand = SCAFFALE.filter(
    p =>
      !escluso(a, p) &&
      !casa.some(
        c =>
          c.certo >= 0.32 &&
          (stessaCosa(c.d.nome, p.nome) || (p.e.test(c.d.nome.toLowerCase()) && gruppoDi(c.d.nome) === p.gruppo)),
      ),
  ).map(p => {
    const suoi = voci
      .filter(v => p.e.test(v.nome) && gruppoDi(v.nome) === p.gruppo)
      .map(v => v.g)
      .sort();
    const recenti = new Set(suoi.filter(g => d.giorni.includes(g))).size;
    const g = d.gruppi.find(x => x.k === p.gruppo);
    const freq = n ? (g?.volte ?? 0) / n : 0;
    const voluto = (SPESSO[p.gruppo] ?? 3) / 7;
    // Un gruppo che manca sale, uno che c'è già abbastanza scende; lo stesso cibo di sempre scende ancora.
    const varieta = 0.65 + 0.85 * Math.max(0, Math.min(1, 1 - freq / voluto));
    const nuovo = 1 - 0.65 * Math.min(1, n ? recenti / Math.min(n, 5) : 0);
    const stagione = p.mesi && !p.mesi.includes(mese) ? 0.45 : 1;
    const fatica = p.min <= 5 ? 1 : p.min <= 12 ? 0.94 : p.min <= 25 ? 0.86 : 0.78;
    return {
      p,
      v: valoriDi(p),
      ultima: suoi.at(-1),
      m: varieta * nuovo * stagione * fatica * [1, 0.92, 0.78][p.costo - 1] * (0.94 + 0.12 * seme(sett + p.id)),
    };
  });
  const vale = (c: (typeof cand)[number]) => {
    let s = 0.16;
    const porta: Consiglio['porta'] = [];
    for (const m of d.mancano) {
      const q = ((c.v[m.k] ?? 0) * c.p.g) / 100;
      const quota = q / m.rif;
      const r = resta.get(m.k) ?? 0;
      if (quota <= 0) continue;
      const utile = Math.min(quota, m.quota) * Math.max(r, 0) * PESO[m.k]!;
      s += Math.min(utile, 0.32);
      if (quota >= 0.08)
        porta.push({
          k: m.k,
          nome: minuscolo(m.nome),
          q,
          u: m.u,
          quota: Math.min(quota, 1) * PESO[m.k]! * (0.4 + m.quota),
        });
    }
    const kc = ((c.v.energia_kcal ?? 0) * c.p.g) / 100;
    s += fame * Math.min(kc / 700, 0.35);
    return {
      punti: s * c.m * Math.pow(0.52, presi.get(c.p.gruppo) ?? 0),
      porta: porta.sort((x, y) => y.quota - x.quota),
    };
  };
  const out: Consiglio[] = [];
  const liberi = [...cand];
  while (out.length < quanti && liberi.length) {
    let i = 0,
      best = { punti: -1, porta: [] as Consiglio['porta'] };
    liberi.forEach((c, k) => {
      const x = vale(c);
      if (x.punti > best.punti) {
        best = x;
        i = k;
      }
    });
    const [c] = liberi.splice(i, 1);
    presi.set(c.p.gruppo, (presi.get(c.p.gruppo) ?? 0) + 1);
    for (const m of d.mancano) {
      const q = ((c.v[m.k] ?? 0) * c.p.g) / 100 / m.rif;
      resta.set(m.k, Math.max(0, (resta.get(m.k) ?? 0) - q * 0.4));
    }
    out.push({
      p: c.p,
      punti: best.punti,
      porta: best.porta.slice(0, 2),
      ultima: c.ultima,
      come: (c.p.usi.find(([r]) => !r || r.test(abituali)) ?? c.p.usi.at(-1)!)[1],
      perche: best.porta.length
        ? best.porta
            .slice(0, 2)
            .map(x => `${num(x.q)} ${x.u} di ${x.nome}`)
            .join(' e ')
        : [
            ((c.v.proteine_g ?? 0) * c.p.g) / 100 >= 8 && `${num(((c.v.proteine_g ?? 0) * c.p.g) / 100)} g di proteine`,
            `${num(((c.v.energia_kcal ?? 0) * c.p.g) / 100)} kcal`,
          ]
            .filter(Boolean)
            .join(' e '),
    });
  }
  return out;
}

// ---- quanto costa ----
/** L'ultima volta che questo cibo è stato comprato con un prezzo leggibile. */
export const ultimoPrezzo = (a: Archivio, p: Prodotto): Comprato | undefined =>
  a
    .tutte('dispensa')
    .map(r => r.d)
    .filter(d => d.prezzo && p.e.test(d.nome.toLowerCase()) && gruppoDi(d.nome) === p.gruppo)
    .sort((x, y) => (y.giorno + y.ora).localeCompare(x.giorno + x.ora))[0];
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
  consigli: Consiglio[];
  casa: InCasa[];
  ripetuti: Cibo[];
}
export function spesa(a: Archivio, adesso = new Date(), quanti = 8): Spesa {
  const d = dieta(a, giornoDi(adesso));
  const casa = inCasa(a, adesso);
  return { dieta: d, casa, ripetuti: ripetuti(d), consigli: consigli(a, adesso, quanti, d, casa) };
}

const lista = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);
/** Per il cervello e per gli agenti: poche righe, con scritto quanto fidarsi. */
export function spesaParole(a: Archivio, adesso = new Date()): string {
  const s = spesa(a, adesso, 6);
  // Chi ha appena fatto la spesa e non ha ancora segnato un pasto ha già qualcosa in casa di cui parlare.
  if (!s.dieta.giorni.length && !s.casa.length) return '';
  const vecchio = s.dieta.vecchia ? ` (ma l'ultimo giorno segnato è il ${s.dieta.giorni.at(-1)})` : '';
  return [
    s.dieta.giorni.length &&
      s.dieta.mancano.length &&
      `Gli manca di più: ${lista(s.dieta.mancano.slice(0, 5).map(m => `${minuscolo(m.nome)} ${num(m.v)} di ${num(m.rif)} ${m.u}`))}, contando ${s.dieta.giorni.length} giorni segnati${vecchio}.`,
    s.dieta.troppo.length &&
      `Supera il consigliato: ${lista(s.dieta.troppo.map(m => `${minuscolo(m.nome)} ${num(m.v)} ${m.u} con un tetto di ${num(m.rif)}, soprattutto da ${lista(m.da)}`))}.`,
    avanzi(a, giornoDi(adesso)).length &&
      `Avanzi già pronti, da proporre per primi: ${lista(avanzi(a, giornoDi(adesso)).map(x => `${x.d.titolo} (${x.d.porzioni} ${x.d.porzioni === 1 ? 'porzione' : 'porzioni'})`))}.`,
    s.ripetuti.length &&
      `Ripete molto: ${lista(s.ripetuti.slice(0, 6).map(c => `${c.nome} (${c.giorni} giorni su ${s.dieta.giorni.length})`))}.`,
    s.dieta.giorni.length &&
      s.dieta.gruppi.some(g => !g.volte && SPESSO[g.k]) &&
      `Mai segnati in questi giorni: ${lista(s.dieta.gruppi.filter(g => !g.volte && SPESSO[g.k]).map(g => g.nome.toLowerCase()))}.`,
    s.dieta.giorni.length &&
      s.consigli.length &&
      `Da comprare l'app consiglia: ${lista(s.consigli.map(c => c.p.nome.toLowerCase()))}.`,
    s.casa.length &&
      `Forse in casa (indicativo, può essere già finito): ${lista(s.casa.map(c => `${c.d.nome.toLowerCase()}${c.dice === 'c’è' ? '' : ` (${c.dice})`}`))}.`,
    s.casa.some(c => c.presto) &&
      `Da usare per primi, sono freschi e stanno per scadere: ${lista(s.casa.filter(c => c.presto).map(c => c.d.nome.toLowerCase()))}.`,
  ]
    .filter(Boolean)
    .join('\n');
}
