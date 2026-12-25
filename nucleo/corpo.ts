// Come il corpo cambia il cibo: movimento, sonno e battito regolano obiettivo, acqua e caffeina.
// Regola: si usa il dato di quel giorno se c'è, altrimenti le abitudini vere. Mai un numero inventato.
import type { Archivio } from './calcoli.ts';
import { bereDel, dataDi, dosi, giornoDi, sommaPasti, spostaGiorno, oraDi, ultimoPeso } from './calcoli.ts';
import { bandDi, giorniBand, pocoPortata, quantoFa, statoBand } from './band.ts';
import { consumoFormula, energiaScelta, rifAcqua, riposoFormula, ritmoSano, senzaPiano } from './persona.ts';
import { daSola } from './ripete.ts';

const ore = (o: string) => Number(o.slice(0, 2)) + Number(o.slice(3, 5)) / 60;
const mediana = (l: number[]) => {
  const s = l.slice().sort((x, y) => x - y);
  const m = s.length >> 1;
  return !s.length ? undefined : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const media = (l: number[]) => l.reduce((s, x) => s + x, 0) / l.length;
export const hm = (h: number) => {
  const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const inOre = (min: number) =>
  `${Math.floor(Math.round(min) / 60)} h ${String(Math.round(min) % 60).padStart(2, '0')}`;

// ---- abitudini ----
export interface Abitudini {
  passi?: number;
  kcal?: number;
  sonno_min?: number;
  /** ora in cui ti addormenti, contata dalla mattina: 25 è l'una di notte */ letto?: number;
  sveglia?: number;
  riposo?: number;
  giorni: number;
  notti: number;
  da: string;
  a: string;
  /** quota dei passi del giorno già fatta alla fine di ogni ora */ ritmo: number[];
}
/**
 * Il tuo solito: mediana degli ultimi 28 giorni misurati, anche se sono di un po' fa. Si guardano i due mesi prima dell'ultimo dato:
 * le abitudini di un'altra stagione non sono quelle di adesso. Si torna più indietro solo se lì dentro ce ne sono meno di cinque.
 */
export function abitudini(a: Archivio, giorno: string, quanti = 28): Abitudini | null {
  const tutti = giorniBand(a).filter(g => g !== giorno);
  let g = tutti.filter(x => x < giorno);
  if (g.length < 7) g = tutti;
  const v = g.map(x => ({ g: x, b: bandDi(a, x)! }));
  const vicini = (l: typeof v) => {
    const u = l.at(-1);
    if (!u) return l;
    const r = l.filter(x => x.g >= spostaGiorno(u.g, -60));
    return (r.length >= 5 ? r : l.slice(-5)).slice(-quanti);
  };
  const pieni = vicini(v.filter(x => !pocoPortata(x.b)));
  const notti = vicini(v.filter(x => x.b.sonno_da && x.b.sonno_min));
  if (!pieni.length && !notti.length) return null;
  const di = (f: (b: NonNullable<ReturnType<typeof bandDi>>) => number | undefined, l = pieni) =>
    mediana(l.map(x => f(x.b)).filter((x): x is number => x != null));
  const letto = (o: string) => {
    const h = ore(o);
    return h < 15 ? h + 24 : h;
  };
  const per = Array<number>(24).fill(0);
  for (const { b } of pieni)
    if (b.passi_ore && b.passi)
      b.passi_ore.forEach((p, i) => {
        per[i] += p / b.passi!;
      });
  const tot = per.reduce((s, x) => s + x, 0);
  let c = 0;
  const usati = [...pieni, ...notti].map(x => x.g).sort();
  // Senza passi ora per ora si immagina un movimento uguale dalle 8 alle 23.
  const ritmo = per.map((x, i) => (tot ? (c += x) / tot : Math.max(0, Math.min(1, (i + 1 - 8) / 15))));
  return {
    passi: di(b => b.passi),
    kcal: di(b => b.kcal),
    sonno_min: di(b => b.sonno_min, notti),
    letto: di(b => letto(b.sonno_da!), notti),
    sveglia: di(b => ore(b.sonno_a!), notti),
    riposo: di(b => b.battito_riposo),
    giorni: pieni.length,
    notti: notti.length,
    da: usati[0],
    a: usati.at(-1)!,
    ritmo,
  };
}

// ---- movimento ed energia ----
/** Le calorie misurate al polso sbagliano parecchio, e in modo diverso per ogni attività: si conta metà della differenza dal solito. */
const FIDUCIA = 0.5;
const KCAL_PASSO = 0.04;
export interface Movimento {
  passi?: number;
  kcal?: number;
  /** kcal in più del solito, come misurate */ oltre: number;
  /** kcal che si aggiungono all'obiettivo */ extra: number;
  da: 'band' | 'passi' | 'allenamento' | null;
  allenamento: number;
  finora: boolean;
}
/**
 * Quanto ti sei mosso più del solito. A giornata in corso si confronta con il solito a quell'ora, non col giorno intero.
 * Va solo in su: un giorno fermo non toglie cibo. Un allenamento segnato a mano non si somma alla band, che lo vede già: vale il più grande dei due.
 */
export function movimento(a: Archivio, giorno: string, adesso = new Date()): Movimento {
  const b = bandDi(a, giorno),
    ab = abitudini(a, giorno),
    finora = giorno === giornoDi(adesso);
  const segnati = a.tutte('attivita');
  const allenamento = segnati.filter(x => x.d.giorno === giorno).reduce((s, x) => s + (x.d.kcal ?? 0), 0);
  // Gli allenamenti di sempre stanno già nel consumo di base: in più conta solo quello che supera la media del mese prima.
  const mese = segnati.filter(x => x.d.giorno < giorno && x.d.giorno >= spostaGiorno(giorno, -28));
  const solito = mese.reduce((s, x) => s + (x.d.kcal ?? 0), 0) / 28;
  let quota = 1;
  if (finora && ab) {
    // Un file porta il totale senza dire fin dove arriva: si confronta con il solito a quest'ora.
    const h = ore(b?.fino ?? oraDi(adesso)),
      i = Math.floor(h),
      prima = i ? ab.ritmo[i - 1] : 0;
    quota = prima + (ab.ritmo[Math.min(23, i)] - prima) * (h - i);
  }
  const daBand = b?.kcal && ab?.kcal ? b.kcal - ab.kcal * quota : null;
  const daPassi = b?.passi && ab?.passi ? (b.passi - ab.passi * quota) * KCAL_PASSO : null;
  const misura = daBand ?? daPassi ?? 0;
  const oltre = Math.max(0, misura, allenamento - solito);
  const extra = Math.round((oltre * FIDUCIA) / 10) * 10;
  return {
    passi: b?.passi,
    kcal: b?.kcal,
    oltre,
    extra: extra >= 30 ? extra : 0,
    da: oltre <= 0 ? null : allenamento >= misura ? 'allenamento' : daBand != null ? 'band' : 'passi',
    allenamento,
    finora,
  };
}

// ---- giorni completi ----
/** Un giorno è completo se lo dici tu; se non lo dici, quando ci sono almeno pranzo e cena. */
export function completo(a: Archivio, giorno: string): { si: boolean; detto: boolean } {
  const d = a.prendi('giorno', giorno)?.d;
  if (d) return { si: d.completo, detto: true };
  const m = new Set(a.pastiDel(giorno).map(p => p.d.momento));
  return { si: m.has('pranzo') && m.has('cena'), detto: false };
}

/**
 * Ieri è cominciato e non finito? Solo pranzo o cena, solo se quel giorno qualcosa è stato segnato e non l'hai già chiuso tu:
 * un giorno vuoto resta vuoto e non chiede niente.
 */
export function buco(a: Archivio, adesso = new Date()): { giorno: string; momento: 'pranzo' | 'cena' } | null {
  const giorno = spostaGiorno(giornoDi(adesso), -1);
  const ps = a.pastiDel(giorno);
  if (!ps.some(p => !daSola(p.id)) || completo(a, giorno).si || a.prendi('giorno', giorno)) return null;
  const m = new Set(ps.map(p => p.d.momento));
  return { giorno, momento: m.has('pranzo') ? 'cena' : 'pranzo' };
}

// ---- consumo vero ----
export interface Consumo {
  /** kcal al giorno che tengono fermo il peso, nella stessa misura in cui registri */ kcal?: number;
  mangiato?: number;
  /** kg a settimana */ ritmo?: number;
  giorni: number;
  pesate: number;
  durata: number;
  manca: string[];
}
const KCAL_KG = 7700;
/**
 * Il consumo ricavato da te: quanto mangi in media meno quello che è finito nel peso. Se registri sempre un po' meno del vero,
 * anche il risultato è nella stessa misura, quindi l'obiettivo resta giusto per come registri tu.
 */
export function consumo(a: Archivio, fino: string): Consumo {
  const da = spostaGiorno(fino, -41);
  const pesi = a
    .tutte('peso')
    .map(x => x.d)
    .filter(p => p.giorno >= da && p.giorno <= fino)
    .sort((x, y) => x.giorno.localeCompare(y.giorno));
  const t = (g: string) => dataDi(g).getTime() / 864e5;
  const durata = pesi.length > 1 ? Math.round(t(pesi.at(-1)!.giorno) - t(pesi[0].giorno)) : 0;
  const inizio = pesi[0]?.giorno ?? da;
  const giorni: number[] = [];
  // Il peso di una mattina racconta i giorni prima: quello che si mangia dopo l'ultima pesata non c'entra ancora.
  for (let g = inizio; g < (pesi.at(-1)?.giorno ?? fino); g = spostaGiorno(g, 1))
    if (completo(a, g).si) {
      const k = sommaPasti(a.pastiDel(g).map(p => p.d)).valori.energia_kcal;
      if (k) giorni.push(k);
    }
  const manca = [
    pesi.length < 3 && `${3 - pesi.length} ${pesi.length === 2 ? 'pesata' : 'pesate'}`,
    durata < 14 &&
      (pesi.length ? `${14 - durata} giorni fra la prima e l’ultima pesata` : 'due settimane fra la prima e l’ultima'),
    giorni.length < 10 && `${10 - giorni.length} giorni completi`,
  ].filter((x): x is string => !!x);
  const r: Consumo = { giorni: giorni.length, pesate: pesi.length, durata, manca };
  if (manca.length) return r;
  const mx = media(pesi.map(p => t(p.giorno))),
    my = media(pesi.map(p => p.kg));
  // La pendenza è quella di mezzo fra tutte le coppie di pesate lontane almeno una settimana: una pesata sbagliata non la sposta.
  const coppie = pesi.flatMap((x, i) =>
    pesi
      .slice(i + 1)
      .filter(y => t(y.giorno) - t(x.giorno) >= 7)
      .map(y => (y.kg - x.kg) / (t(y.giorno) - t(x.giorno))),
  );
  const pend = mediana(coppie)!;
  const mangiato = media(giorni);
  const dati = mangiato - pend * KCAL_KG;
  // Quanto fidarsi: la dispersione delle pesate attorno alla retta e quella dei giorni. Se si sa chi sei, la formula pesa in proporzione a quanto i dati sono incerti.
  const sxx = pesi.reduce((s, p) => s + (t(p.giorno) - mx) ** 2, 0),
    sparso = Math.max(
      0.0225,
      pesi.reduce((s, p) => s + (p.kg - my - pend * (t(p.giorno) - mx)) ** 2, 0) / Math.max(1, pesi.length - 2),
    );
  const errore = Math.hypot(
    Math.sqrt(sparso / sxx) * KCAL_KG,
    Math.sqrt(giorni.reduce((s, x) => s + (x - mangiato) ** 2, 0) / (giorni.length - 1) / giorni.length),
  );
  const f = consumoFormula(a.profilo(), pesi.at(-1)!.kg);
  const pd = 1 / errore ** 2,
    pf = f ? 1 / (f * 0.12) ** 2 : 0;
  const kcal = f ? (dati * pd + f * pf) / (pd + pf) : dati;
  return kcal > 1000 && kcal < 6000
    ? { ...r, kcal, mangiato, ritmo: pend * 7 }
    : { ...r, manca: ['pesate più regolari: questi numeri non tornano fra loro'] };
}

export interface Obiettivo {
  energia: number | null;
  base: number | null;
  extra: number;
  movimento: Movimento;
  consumo: Consumo;
  /** la base viene dai tuoi dati e non dal numero scritto a mano */ adattato: boolean;
}
export function obiettivo(a: Archivio, giorno: string, adesso = new Date()): Obiettivo {
  const p = a.profilo();
  const m = movimento(a, giorno, adesso);
  const c = consumo(a, giorno);
  const kg = ultimoPeso(a, giorno)?.kg;
  const adattato = !p.obiettivo_fisso && c.kcal != null && !senzaPiano(p, adesso, kg);
  const base = adattato
    ? // Anche con i suoi dati, un obiettivo non scende sotto quello che il corpo spende da fermo.
      Math.round(
        Math.max(
          c.kcal! + (ritmoSano(p, kg, adesso) * KCAL_KG) / 7,
          Math.min(c.kcal!, riposoFormula(p, kg, adesso) ?? 0),
        ) / 50,
      ) * 50
    : (energiaScelta(p, kg, adesso) ?? null);
  // Un numero scritto a mano, magari da un medico, resta quello anche se ci si muove di più.
  const extra = p.livello === 'manuale' ? 0 : m.extra;
  return { energia: base == null ? null : base + extra, base, extra, movimento: m, consumo: c, adattato };
}

/** Il peso senza i su e giù: ogni pesata sposta la linea in proporzione a quanto tempo è passato. */
export function pesoLiscio(a: Archivio): { giorno: string; kg: number }[] {
  const l = a
    .tutte('peso')
    .map(x => x.d)
    .sort((x, y) => x.giorno.localeCompare(y.giorno));
  // Una media che insegue arriva sempre in ritardo. La seconda misura il ritardo della prima, e lo si toglie.
  let uno = 0,
    due = 0,
    prima = '';
  return l.map(p => {
    const g = prima ? (dataDi(p.giorno).getTime() - dataDi(prima).getTime()) / 864e5 : Infinity;
    prima = p.giorno;
    if (g >= 45) uno = due = p.kg;
    else {
      const q = 1 - Math.exp(-g / 10);
      uno += (p.kg - uno) * q;
      due += (uno - due) * q;
    }
    return { giorno: p.giorno, kg: 2 * uno - due };
  });
}
export interface Previsione {
  /** kg al giorno, dalla retta delle ultime sei settimane */ alGiorno: number;
  /** assente se a questo ritmo non ci si arriva entro due anni */ quando?: string;
  presto?: string;
  tardi?: string;
}
/** Quando si arriva al peso voluto se si continua così. Il «fra» viene dall'incertezza della pendenza, non è decorazione. */
export function previsione(a: Archivio, oggi: string): Previsione | null {
  const meta = a.profilo().peso_meta;
  const t = (g: string) => dataDi(g).getTime() / 864e5;
  const l = a
    .tutte('peso')
    .map(x => x.d)
    .filter(p => p.giorno <= oggi && p.giorno > spostaGiorno(oggi, -42))
    .sort((x, y) => x.giorno.localeCompare(y.giorno));
  if (l.length < 4 || t(l.at(-1)!.giorno) - t(l[0].giorno) < 14) return null;
  const mx = media(l.map(p => t(p.giorno))),
    my = media(l.map(p => p.kg));
  const sxx = l.reduce((s, p) => s + (t(p.giorno) - mx) ** 2, 0);
  const b = l.reduce((s, p) => s + (t(p.giorno) - mx) * (p.kg - my), 0) / sxx;
  const sparso = Math.max(
    0.0225,
    l.reduce((s, p) => s + (p.kg - my - b * (t(p.giorno) - mx)) ** 2, 0) / (l.length - 2),
  );
  const e = Math.sqrt(sparso / sxx);
  const r: Previsione = { alGiorno: b };
  if (!meta) return r;
  const manca = meta - (my + b * (t(oggi) - mx));
  const fra = (v: number) =>
    manca / v > 0 && manca / v <= 730 ? spostaGiorno(oggi, Math.round(manca / v)) : undefined;
  if (Math.abs(b * 7) < 0.05) return r;
  const verso = Math.sign(b);
  return {
    ...r,
    quando: fra(b),
    presto: fra(b + verso * e),
    ...(b * (b - verso * e) > 0 ? { tardi: fra(b - verso * e) } : {}),
  };
}
/** Un chilo in pochi giorni non è grasso né muscolo: servirebbero 7.700 kcal di differenza. */
export function saltoPeso(a: Archivio, giorno: string, kg: number): string | null {
  const p = a
    .tutte('peso')
    .map(x => x.d)
    .filter(x => x.giorno < giorno && x.giorno >= spostaGiorno(giorno, -5))
    .sort((x, y) => y.giorno.localeCompare(x.giorno))[0];
  return p && Math.abs(kg - p.kg) >= 1
    ? `${kg > p.kg ? 'Più' : 'Meno'} ${Math.abs(kg - p.kg)
        .toFixed(1)
        .replace('.', ',')} kg in pochi giorni: è quasi tutta acqua`
    : null;
}

/** Un millilitro in più per ogni caloria spesa oltre il solito, arrotondato al bicchiere. */
export function acquaDi(a: Archivio, giorno: string, adesso = new Date()) {
  const base = a.profilo().acqua_ml ?? rifAcqua(a.profilo());
  const extra = Math.round(movimento(a, giorno, adesso).oltre / 100) * 100;
  return { base, extra, ml: base + extra };
}

// ---- caffeina e sonno ----
/**
 * Quanta caffeina può restare in circolo quando ti addormenti. Gardiner 2023 (doi 10.1016/j.smrv.2023.101764): per non perdere sonno,
 * 107 mg vanno presi almeno 8,8 ore prima e 217,5 mg almeno 13,2. Con un dimezzamento di 5 ore restano 33 e 36 mg: la soglia è la stessa.
 */
export const SOGLIA_LETTO = 35;
const KE = Math.LN2 / 5;
const PICCO = 4 / (4 - KE);
export interface Caffe {
  /** ore dalla mattina, 25 = l'una */ letto: number;
  /** false: non si sa a che ora dormi, si suppone mezzanotte */ noto: boolean;
  aLetto: number;
  /** fino a che ora va bene un'altra dose; null se per oggi basta, anche perché quell'ora è già passata */ entro:
    number | null;
}
export function caffe(a: Archivio, giorno: string, mg: number, adesso = new Date()): Caffe {
  const ab = abitudini(a, giorno);
  const letto = ab?.letto ?? 24;
  const resta = (q: number, h: number) => q * PICCO * Math.exp(-KE * h);
  const aLetto = dosi(a, giorno)
    .filter(d => d.t < letto)
    .reduce((s, d) => s + resta(d.mg, letto - d.t), 0);
  const spazio = SOGLIA_LETTO - aLetto;
  const entro = spazio <= 0 ? null : letto - Math.max(0, Math.log((mg * PICCO) / spazio) / KE);
  const ora = giorno === giornoDi(adesso) ? adesso.getHours() + adesso.getMinutes() / 60 : 5;
  return { letto, noto: ab?.letto != null, aLetto, entro: entro != null && entro > ora ? entro : null };
}

// ---- tutto insieme ----
export interface Quadro {
  obiettivo: Obiettivo;
  acqua: ReturnType<typeof acquaDi>;
  caffe: Caffe;
  abitudini: Abitudini | null;
  notte?: { min: number; solito?: number; corta: boolean; da?: string; a?: string };
  riposo?: { bpm: number; solito?: number; alto: boolean };
  /** ci sono dati di quel giorno, o solo abitudini */ vivo: boolean;
  ferma?: string;
}
export function quadro(a: Archivio, giorno: string, adesso = new Date(), mg = 63): Quadro {
  const b = bandDi(a, giorno),
    ab = abitudini(a, giorno);
  const sb = statoBand(a, giornoDi(adesso));
  const notte = b?.sonno_min
    ? {
        min: b.sonno_min,
        solito: ab?.sonno_min,
        corta: b.sonno_min < 360 || (ab?.sonno_min != null && b.sonno_min < ab.sonno_min - 60),
        da: b.sonno_da,
        a: b.sonno_a,
      }
    : undefined;
  const riposo = b?.battito_riposo
    ? { bpm: b.battito_riposo, solito: ab?.riposo, alto: ab?.riposo != null && b.battito_riposo >= ab.riposo + 5 }
    : undefined;
  return {
    obiettivo: obiettivo(a, giorno, adesso),
    acqua: acquaDi(a, giorno, adesso),
    caffe: caffe(a, giorno, mg, adesso),
    abitudini: ab,
    notte,
    riposo,
    vivo: !!b,
    ferma: sb?.ferma ? sb.ultimo : undefined,
  };
}
const N = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
/** Il quadro a parole, per il cervello e per gli agenti. */
export function quadroParole(a: Archivio, giorno: string, adesso = new Date()): string {
  const q = quadro(a, giorno, adesso),
    o = q.obiettivo,
    m = o.movimento,
    ab = q.abitudini;
  const righe = [
    o.energia != null &&
      `Obiettivo del giorno: ${N.format(o.energia)} kcal${o.extra ? ` (${N.format(o.base!)} di base, +${o.extra} perché si è mosso più del solito)` : ''}${o.adattato ? `; la base viene dal suo peso e da quello che mangia` : ''}.`,
    m.passi != null &&
      `Passi${m.finora ? ' finora' : ''}: ${N.format(m.passi)}${ab?.passi ? `, di solito ${N.format(ab.passi)} in un giorno intero` : ''}.`,
    m.allenamento > 0 && `Allenamento segnato: ${N.format(m.allenamento)} kcal.`,
    q.notte &&
      `Ha dormito ${inOre(q.notte.min)}${q.notte.solito ? `, di solito ${inOre(q.notte.solito)}` : ''}${q.notte.corta ? '. Notte corta: è normale che abbia più fame, ma il fabbisogno non cambia' : ''}.`,
    q.riposo?.alto && `Battito a riposo ${q.riposo.bpm}, più alto del suo solito (${N.format(q.riposo.solito!)}).`,
    q.caffe.noto &&
      `Di solito si addormenta alle ${hm(q.caffe.letto)}. A quell'ora avrà ancora ${N.format(q.caffe.aLetto)} mg di caffeina in circolo; per dormire bene meglio restare sotto ${SOGLIA_LETTO}: ${q.caffe.entro == null ? 'un altro caffè lo supererebbe, per oggi basta' : `un espresso va bene fino alle ${hm(q.caffe.entro)}`}.`,
    q.acqua.extra > 0 && `Acqua: ${N.format(q.acqua.ml)} ml, ${q.acqua.extra} più del solito per il movimento.`,
    !q.vivo &&
      q.ferma &&
      `La band non manda dati dal ${q.ferma} (${quantoFa(q.ferma, giornoDi(adesso))}): valgono le sue abitudini di allora.`,
  ].filter(Boolean);
  return righe.join('\n');
}

// ---- confronti ----
export interface Confronto {
  nome: string;
  u: 'kcal' | 'ore';
  lati?: { dice: string; v: number; n: number }[];
  manca?: string;
}
/** Cibo, movimento e sonno si muovono insieme? Si confrontano due gruppi di giorni veri, e solo se ce ne sono almeno tre per parte. */
export function confronti(a: Archivio, giorni: string[]): Confronto[] {
  const g = giorni.map(x => {
    const b = bandDi(a, x),
      d = bandDi(a, spostaGiorno(x, 1));
    return {
      ok: completo(a, x).si,
      kcal: sommaPasti(a.pastiDel(x).map(p => p.d)).valori.energia_kcal,
      passi: pocoPortata(b) ? undefined : b?.passi,
      sonno: b?.sonno_min,
      dopo: d?.sonno_min,
      letto: d?.sonno_da ? ore(d.sonno_da) : undefined,
      segna: bereDel(a, x).voci.length > 0,
      x,
    };
  });
  const fai = (
    nome: string,
    u: Confronto['u'],
    l: { chiave: number; v: number }[],
    alto: string,
    basso: string,
    cosa: string,
    soglia?: number,
  ): Confronto => {
    const s = soglia ?? mediana(l.map(z => z.chiave)) ?? 0;
    const su = l.filter(z => (soglia == null ? z.chiave > s : z.chiave >= s)).map(z => z.v),
      giu = l.filter(z => (soglia == null ? z.chiave <= s : z.chiave < s)).map(z => z.v);
    return su.length < 3 || giu.length < 3
      ? { nome, u, manca: `Servono almeno 3 giorni per parte con ${cosa}: ora sono ${su.length} e ${giu.length}.` }
      : {
          nome,
          u,
          lati: [
            { dice: alto, v: media(su), n: su.length },
            { dice: basso, v: media(giu), n: giu.length },
          ],
        };
  };
  return [
    fai(
      'Quando ti muovi di più, mangi di più?',
      'kcal',
      g.flatMap(x => (x.ok && x.kcal && x.passi ? [{ chiave: x.passi, v: x.kcal }] : [])),
      'Giorni più mossi',
      'Giorni più fermi',
      'pasti completi e passi',
    ),
    fai(
      'Dopo una notte corta mangi di più?',
      'kcal',
      g.flatMap(x => (x.ok && x.kcal && x.sonno ? [{ chiave: -x.sonno, v: x.kcal }] : [])),
      'Notti più corte',
      'Notti più lunghe',
      'pasti completi e sonno',
    ),
    fai(
      'La caffeina ti toglie sonno?',
      'ore',
      g.flatMap(x => (x.segna && x.dopo ? [{ chiave: caffe(a, x.x, 0.001).aLetto, v: x.dopo / 60 }] : [])),
      `Più di ${SOGLIA_LETTO} mg a letto`,
      'Meno',
      'caffeina segnata e sonno',
      SOGLIA_LETTO,
    ),
  ];
}
