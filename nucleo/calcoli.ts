import { impara, inItaliano } from './lingua.ts';
import type { Alimento, Momento, Pasto, Riga, Tipi, Tipo, Valori, Voce } from './tipi.ts';
import { BEVANDE, NUTRIENTI } from './tipi.ts';

const due = (n: number) => String(n).padStart(2, '0');
export const giornoDi = (d: Date) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
export const oraDi = (d: Date) => `${due(d.getHours())}:${due(d.getMinutes())}`;
/** Una data che esiste davvero: il 31 febbraio passerebbe per una stringa giusta e il suo pasto non si vedrebbe in nessun giorno. */
export const giornoVero = (g: string) => /^\d{4}-\d{2}-\d{2}$/.test(g) && giornoDi(dataDi(g)) === g;
export const dataDi = (giorno: string) => {
  const [a, m, g] = giorno.split('-').map(Number);
  return new Date(a, m - 1, g, 12);
};
export const spostaGiorno = (giorno: string, n: number) => {
  const d = dataDi(giorno);
  d.setDate(d.getDate() + n);
  return giornoDi(d);
};
export const nuovoId = () => globalThis.crypto.randomUUID();

export function momentoDa(ora: string): Momento {
  const h = Number(ora.slice(0, 2)) + Number(ora.slice(3, 5)) / 60;
  if (h >= 5 && h < 11) return 'colazione';
  if (h >= 12 && h < 15.5) return 'pranzo';
  if (h >= 19 && h < 23.5) return 'cena';
  return 'spuntino';
}

export const valoreVoce = (v: Voce, k: keyof Valori) => {
  const x = v.per100[k];
  return x == null ? null : (x * v.grammi) / 100;
};

export interface Totale {
  valori: Valori;
  parziali: Set<keyof Valori>;
}
/** Somma di grammi × densità. Se a una voce manca un valore, il totale c'è ma è segnato come parziale. */
export function somma(voci: Voce[]): Totale {
  const valori: Valori = {};
  const parziali = new Set<keyof Valori>();
  for (const { k } of NUTRIENTI) {
    let tot = 0,
      noti = 0;
    for (const v of voci) {
      const x = valoreVoce(v, k);
      if (x == null) {
        if (k !== 'caffeina_mg' && k !== 'alcol_g') parziali.add(k);
      } else {
        tot += x;
        noti++;
      }
    }
    if (noti) valori[k] = tot;
  }
  return { valori, parziali };
}
export const sommaPasti = (pasti: Pasto[]) => somma(pasti.flatMap(p => p.voci));

/** kcal che ci si aspetta dai macro: serve a riconoscere valori che non tornano. */
export function energiaDaMacro(v: Valori): number | null {
  if (v.proteine_g == null || v.carboidrati_g == null || v.grassi_g == null) return null;
  return 4 * v.proteine_g + 4 * v.carboidrati_g + 9 * v.grassi_g + 2 * (v.fibra_g ?? 0) + 7 * (v.alcol_g ?? 0);
}
export function nonTorna(v: Valori): boolean {
  const attesa = energiaDaMacro(v);
  if (attesa == null || v.energia_kcal == null) return false;
  if ((v.proteine_g ?? 0) + (v.carboidrati_g ?? 0) + (v.grassi_g ?? 0) > 104) return true;
  const scarto = Math.abs(attesa - v.energia_kcal);
  return scarto > 45 && scarto / Math.max(attesa, v.energia_kcal) > 0.3;
}

/** Vince la più recente; a parità di istante decide il contenuto. */
const piuNuova = (r: Riga, ora: Riga) =>
  r.agg > ora.agg || (r.agg === ora.agg && JSON.stringify(r) > JSON.stringify(ora));
/** Due copie dello stesso diario: insieme fanno quella intera. Dice anche che cosa manca all'una e all'altra. */
export function unisciCopie(a: Riga[], b: Riga[]) {
  const di = (l: Riga[]) => new Map(l.map(r => [`${r.t}/${r.id}`, r]));
  const x = di(a),
    y = di(b);
  const intera: Riga[] = [],
    mancaAdA: Riga[] = [],
    mancaAB: Riga[] = [];
  for (const k of new Set([...x.keys(), ...y.keys()])) {
    const p = x.get(k),
      q = y.get(k);
    const r = p && q ? (piuNuova(q, p) ? q : p) : (p ?? q)!;
    intera.push(r);
    if (!p || piuNuova(r, p)) mancaAdA.push(r);
    if (!q || piuNuova(r, q)) mancaAB.push(r);
  }
  return { intera, mancaAdA, mancaAB };
}

/** Un archivio in memoria, uguale su telefono e server. */
export class Archivio {
  righe = new Map<string, Riga>();
  private perGiorno: Map<string, Riga<'pasto'>[]> | null = null;
  static chiave(t: Tipo, id: string) {
    return `${t}/${id}`;
  }
  prendi<T extends Tipo>(t: T, id: string): Riga<T> | undefined {
    const r = this.righe.get(Archivio.chiave(t, id));
    return r && !r.via ? (r as Riga<T>) : undefined;
  }
  tutte<T extends Tipo>(t: T): Riga<T>[] {
    const out: Riga<T>[] = [];
    for (const r of this.righe.values()) if (r.t === t && !r.via) out.push(r as Riga<T>);
    return out;
  }
  /** Tiene la copia più recente; a parità di istante decide il contenuto, così tutti scelgono la stessa. */
  accogli(r: Riga): boolean {
    if (r.t === 'alimento' && r.d.it) impara(r.d.nome, r.d.it);
    const k = Archivio.chiave(r.t, r.id);
    const ora = this.righe.get(k);
    if (ora && !piuNuova(r, ora)) return false;
    this.righe.set(k, r);
    if (r.t === 'pasto') this.perGiorno = null;
    return true;
  }
  profilo(): Tipi['profilo'] {
    return this.prendi('profilo', 'io')?.d ?? {};
  }
  pastiDel(giorno: string): Riga<'pasto'>[] {
    if (!this.perGiorno) {
      const m = new Map<string, Riga<'pasto'>[]>();
      for (const p of this.tutte('pasto')) {
        const l = m.get(p.d.giorno);
        if (l) l.push(p);
        else m.set(p.d.giorno, [p]);
      }
      for (const l of m.values()) l.sort((a, b) => a.d.ora.localeCompare(b.d.ora) || a.d.creato - b.d.creato);
      this.perGiorno = m;
    }
    return [...(this.perGiorno.get(giorno) ?? [])];
  }
}

/** L'ultima pesata, o l'ultima fino a quel giorno. */
export const ultimoPeso = (a: Archivio, fino = '9'): Tipi['peso'] | undefined =>
  a
    .tutte('peso')
    .filter(x => x.d.giorno <= fino)
    .sort((x, y) => x.d.giorno.localeCompare(y.d.giorno))
    .at(-1)?.d;

export interface Bevuta {
  id?: string;
  ora: string;
  nome: string;
  ml: number;
  caffeina: number;
  acqua: boolean;
}
/** Tutto quello che si è bevuto in un giorno: i sorsi segnati e le bevande dentro i pasti. L'alcol non conta come acqua. */
export function bereDel(a: Archivio, giorno: string) {
  const voci: Bevuta[] = a
    .tutte('sorso')
    .filter(s => s.d.giorno === giorno)
    .map(s => ({
      id: s.id,
      ora: s.d.ora,
      nome: s.d.nome,
      ml: s.d.ml,
      caffeina: s.d.caffeina_mg ?? 0,
      acqua: /^acqua/i.test(inItaliano(s.d.nome)),
    }));
  for (const p of a.pastiDel(giorno))
    for (const v of p.d.voci) {
      const c = valoreVoce(v, 'caffeina_mg') ?? 0;
      const beve = v.bevanda && (v.per100.alcol_g ?? 0) < 0.8;
      if (beve || c > 0)
        voci.push({
          ora: p.d.ora,
          nome: v.nome,
          ml: beve ? v.grammi : 0,
          caffeina: c,
          acqua: /^acqua/i.test(inItaliano(v.nome)),
        });
    }
  voci.sort((x, y) => x.ora.localeCompare(y.ora));
  return { voci, ml: voci.reduce((s, v) => s + v.ml, 0), caffeina: voci.reduce((s, v) => s + v.caffeina, 0) };
}
/** L'ultima cosa segnata in un giorno: è quella che toglie il «meno». Le bevande dentro i pasti si tolgono dal pasto. */
export function ultimoSorso(a: Archivio, giorno: string, caffeina: boolean) {
  return a
    .tutte('sorso')
    .filter(s => s.d.giorno === giorno && !!s.d.caffeina_mg === caffeina)
    .sort((x, y) => x.d.ora.localeCompare(y.d.ora) || x.agg - y.agg)
    .at(-1);
}
/** L'ultima volta che hai bevuto questa cosa: porta con sé ml e caffeina già stimati. */
export function bevandaNota(a: Archivio, nome: string) {
  const n = nome.trim().toLowerCase();
  return a
    .tutte('sorso')
    .filter(s => s.d.nome.toLowerCase() === n && s.d.ml > 0 && s.d.caffeina_mg != null)
    .sort((x, y) => (y.d.giorno + y.d.ora).localeCompare(x.d.giorno + x.d.ora))[0]?.d;
}
/** Le tue bevande con caffeina, con i valori stimati dall'IA. Quelle di partenza servono solo finché non ce ne sono abbastanza. */
export function bevandeRapide(a: Archivio, quante = 4) {
  const m = new Map<string, { nome: string; ml: number; caffeina_mg: number; volte: number; quando: string }>();
  for (const { d } of a.tutte('sorso')) {
    if (!d.caffeina_mg || !d.ml) continue;
    const k = d.nome.toLowerCase(),
      q = d.giorno + d.ora,
      c = m.get(k);
    if (!c) m.set(k, { nome: d.nome, ml: d.ml, caffeina_mg: d.caffeina_mg, volte: 1, quando: q });
    else {
      c.volte++;
      if (q >= c.quando) Object.assign(c, { ml: d.ml, caffeina_mg: d.caffeina_mg, quando: q });
    }
  }
  const sue = [...m.values()]
    .sort((x, y) => y.volte - x.volte || y.quando.localeCompare(x.quando))
    .map(({ nome, ml, caffeina_mg }) => ({ nome, ml, caffeina_mg }));
  return [...sue, ...BEVANDE.filter(b => !m.has(b.nome.toLowerCase()))].slice(0, Math.max(quante, 0));
}
/** Caffeina ancora in circolo dopo `ore`: assorbimento in circa tre quarti d'ora, dimezzamento medio di cinque ore. È una stima, varia molto da persona a persona. */
export function residuo(mg: number, ore: number): number {
  if (ore <= 0) return 0;
  const ka = 4,
    ke = Math.LN2 / 5;
  return mg * (ka / (ka - ke)) * (Math.exp(-ke * ore) - Math.exp(-ka * ore));
}
/** Le dosi viste dall'inizio del giorno, in ore: quelle di ieri hanno ore negative. */
export function dosi(a: Archivio, giorno: string) {
  const f = (g: string, d: number) =>
    bereDel(a, g)
      .voci.filter(v => v.caffeina > 0)
      .map(v => ({ t: Number(v.ora.slice(0, 2)) + Number(v.ora.slice(3, 5)) / 60 + d, mg: v.caffeina }));
  return [...f(spostaGiorno(giorno, -1), -24), ...f(giorno, 0)];
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface AlimentoUsato {
  id: string;
  d: Alimento;
  volte: number;
  porzione: number | null;
  ultimo: string;
}
/** Gli alimenti con quante volte li hai mangiati e la tua porzione solita (mediana delle ultime dieci). */
export function alimentiUsati(a: Archivio): AlimentoUsato[] {
  // Una copia dello stesso pasto, o una stima, non è una pesata in più: se ci sono quantità dette, lette o corrette la porzione viene da lì.
  const usi = new Map<string, { g: string; q: number; vale: number }[]>();
  for (const p of a.tutte('pasto'))
    for (const v of p.d.voci) {
      const l = usi.get(v.alimento) ?? [];
      const vale = p.d.fonte.tipo === 'ripetuto' ? 0 : /^(?:detta|etichetta|corretta)$/.test(v.come) ? 2 : 1;
      l.push({ g: p.d.giorno + p.d.ora, q: v.grammi, vale });
      usi.set(v.alimento, l);
    }
  return a
    .tutte('alimento')
    .map(r => {
      const u = (usi.get(r.id) ?? []).sort((x, y) => y.g.localeCompare(x.g));
      return {
        id: r.id,
        d: r.d,
        volte: u.length,
        porzione: u.length
          ? Math.round(
              mediana(
                u
                  .filter(x => x.vale === Math.max(...u.map(y => y.vale)))
                  .slice(0, 10)
                  .map(x => x.q),
              ),
            )
          : null,
        ultimo: u[0]?.g.slice(0, 10) ?? '',
      };
    })
    .sort((x, y) => y.volte - x.volte || y.ultimo.localeCompare(x.ultimo));
}

/** «Il solito»: i pasti che ripeti di più in questo momento della giornata, i più recenti per primi a parità. */
export function soliti(a: Archivio, momento: Momento, giorno: string, quanti = 3) {
  const oggi = new Set(a.pastiDel(giorno).map(p => firma(p.d)));
  const gruppi = new Map<string, { r: Riga<'pasto'>; volte: number; punti: number }>();
  const tutti = a.tutte('pasto').filter(p => p.d.voci.length && p.d.giorno <= giorno);
  // L'età si conta in giorni segnati, non di calendario: dopo una pausa i soliti ci sono ancora, ed è allora che servono di più.
  const giorni = [...new Set(tutti.map(p => p.d.giorno))]
    .filter(g => g !== giorno)
    .sort()
    .reverse();
  const posto = new Map(giorni.map((g, i) => [g, i]));
  for (const p of tutti) {
    const eta = posto.get(p.d.giorno) ?? 0;
    if (eta > 45) continue;
    const f = firma(p.d);
    if (oggi.has(f)) continue;
    const punti = Math.exp(-eta / 14) * (p.d.momento === momento ? 1 : 0.15);
    const g = gruppi.get(f);
    if (!g) gruppi.set(f, { r: p, volte: 1, punti });
    else {
      g.volte++;
      g.punti += punti;
      if (p.d.giorno + p.d.ora > g.r.d.giorno + g.r.d.ora) g.r = p;
    }
  }
  return [...gruppi.values()].sort((x, y) => y.punti - x.punti).slice(0, quanti);
}
const piatto = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
/** Mentre scrivi: i pasti già fatti che cominciano così. Un tocco e sono segnati, senza modello e senza rete. */
export function cercaPasti(a: Archivio, testo: string, quanti = 3): Riga<'pasto'>[] {
  const cerco = piatto(testo)
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 1 && !/^(?:di|al|alla|con|e|un|una|il|la|ho|mangiato)$/.test(w));
  if (!cerco.length || cerco.join('').length < 3) return [];
  const gruppi = new Map<string, { r: Riga<'pasto'>; volte: number; titolo: boolean }>();
  for (const r of a.tutte('pasto')) {
    if (!r.d.voci.length) continue;
    const inizia = (s: string) => {
      const w = piatto(s).split(/[^a-z0-9]+/);
      return cerco.every(c => w.some(x => x.startsWith(c)));
    };
    const titolo = inizia(r.d.titolo);
    if (!titolo && !inizia(`${r.d.titolo} ${r.d.voci.map(v => v.nome.split(',')[0]).join(' ')}`)) continue;
    const f = firma(r.d),
      g = gruppi.get(f);
    if (!g) gruppi.set(f, { r, volte: 1, titolo });
    else {
      g.volte++;
      g.titolo ||= titolo;
      if (r.d.giorno + r.d.ora > g.r.d.giorno + g.r.d.ora) g.r = r;
    }
  }
  return [...gruppi.values()]
    .sort(
      (x, y) =>
        Number(y.titolo) - Number(x.titolo) ||
        y.volte - x.volte ||
        (y.r.d.giorno + y.r.d.ora).localeCompare(x.r.d.giorno + x.r.d.ora),
    )
    .slice(0, quanti)
    .map(x => x.r);
}
/** L'ora a cui fai di solito quel pasto: serve quando lo segni il giorno dopo. */
export function oraSolita(a: Archivio, m: Momento): string {
  const l = a
    .tutte('pasto')
    .filter(p => p.d.momento === m)
    .sort((x, y) => y.d.giorno.localeCompare(x.d.giorno))
    .slice(0, 15)
    .map(p => Number(p.d.ora.slice(0, 2)) * 60 + Number(p.d.ora.slice(3, 5)));
  const x = l.length ? Math.round(mediana(l) / 5) * 5 : { colazione: 510, pranzo: 795, cena: 1215, spuntino: 1020 }[m];
  return `${due(Math.floor(x / 60) % 24)}:${due(x % 60)}`;
}
const firma = (p: Pasto) =>
  p.voci
    .map(v => v.alimento)
    .sort()
    .join('|');
