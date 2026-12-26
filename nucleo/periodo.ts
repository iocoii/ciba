// Settimane, mesi e anni: come si raggruppano i giorni. Un giorno solo balla, la media di una settimana dice molto di più.
import { dataDi, spostaGiorno, type Archivio } from './calcoli.ts';
import { sommaPasti } from './calcoli.ts';
import { completo, obiettivo } from './corpo.ts';
import { macroDi } from './piano.ts';
import { lunediDi } from './settimana.ts';
import type { Valori } from './tipi.ts';

export type Vista = 'settimana' | 'mese' | 'trimestre' | 'anno';
/** Una colonna del grafico: un giorno, una settimana o un mese. `da` e `a` sono compresi. */
export interface Secchio {
  da: string;
  a: string;
  /** posizioni dentro `giorni`, la seconda esclusa */ i: number;
  j: number;
}
export interface Periodo {
  vista: Vista;
  da: string;
  a: string;
  giorni: string[];
  secchi: Secchio[];
  grana: 'giorno' | 'settimana' | 'mese';
}
const primo = (g: string) => `${g.slice(0, 8)}01`;
const spostaMese = (g: string, n: number) => {
  const d = dataDi(primo(g));
  d.setMonth(d.getMonth() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const ultimoDelMese = (g: string) => spostaGiorno(spostaMese(g, 1), -1);

/** Il periodo che contiene quel giorno. Trimestre e anno finiscono con la sua settimana e col suo mese. */
export function periodo(vista: Vista, giorno: string): Periodo {
  const [da, a] =
    vista === 'settimana'
      ? [lunediDi(giorno), spostaGiorno(lunediDi(giorno), 6)]
      : vista === 'mese'
        ? [primo(giorno), ultimoDelMese(giorno)]
        : vista === 'trimestre'
          ? [spostaGiorno(lunediDi(giorno), -84), spostaGiorno(lunediDi(giorno), 6)]
          : [spostaMese(giorno, -11), ultimoDelMese(giorno)];
  const giorni: string[] = [];
  for (let g = da; g <= a; g = spostaGiorno(g, 1)) giorni.push(g);
  const grana = vista === 'settimana' ? 'giorno' : vista === 'anno' ? 'mese' : 'settimana';
  const di = (g: string) => (grana === 'giorno' ? g : grana === 'mese' ? primo(g) : lunediDi(g));
  const secchi: Secchio[] = [];
  let ora = '';
  giorni.forEach((g, i) => {
    if (di(g) !== ora) {
      ora = di(g);
      secchi.push({ da: g, a: g, i, j: i });
    }
    const s = secchi.at(-1)!;
    s.a = g;
    s.j = i + 1;
  });
  return { vista, da, a, giorni, secchi, grana };
}
/** Un giorno che sta nel periodo prima (n = -1) o in quello dopo. */
export const sposta = (vista: Vista, giorno: string, n: number) =>
  vista === 'settimana'
    ? spostaGiorno(giorno, 7 * n)
    : vista === 'trimestre'
      ? spostaGiorno(giorno, 91 * n)
      : spostaMese(giorno, n * (vista === 'anno' ? 12 : 1));

export const media = (l: (number | null | undefined)[]) => {
  const x = l.filter((v): v is number => v != null);
  return x.length ? x.reduce((s, v) => s + v, 0) / x.length : null;
};
export interface Gruppo {
  v: number | null;
  /** su quanti giorni */ n: number;
  /** troppo pochi giorni interi per fidarsi */ poco: boolean;
}
/** La media al giorno di ogni colonna, solo sui giorni interi; se non ce n'è nessuno si usa quello che c'è, segnato come poco. */
export function raggruppa(v: (number | null)[], secchi: Secchio[], meta?: boolean[], totale = false): Gruppo[] {
  return secchi.map(({ i, j }) => {
    const tutti = v.slice(i, j).filter(x => x != null).length;
    const buoni = v.slice(i, j).filter((x, k) => x != null && !meta?.[i + k]);
    const l = buoni.length ? buoni : v.slice(i, j);
    const m = media(l);
    return {
      v: m == null ? null : totale ? m * tutti : m,
      n: buoni.length || tutti,
      poco: !!meta && tutti > 0 && buoni.length < Math.min(3, j - i),
    };
  });
}

export interface VoceConto {
  k: 'energia_kcal' | 'proteine_g' | 'carboidrati_g' | 'grassi_g' | 'fibra_g';
  tot: number;
  rif: number | null;
}
export interface Conto {
  /** giorni completi contati */ giorni: number;
  voci: VoceConto[];
}
/** Il totale di un periodo contro la somma degli obiettivi degli stessi giorni: quelli a metà non entrano né di qua né di là. */
export function conto(a: Archivio, giorni: string[]): Conto {
  const p = a.profilo();
  const somme: { v: Valori; ob: number | null }[] = [];
  for (const g of giorni) {
    const l = a.pastiDel(g);
    if (l.length && completo(a, g).si)
      somme.push({ v: sommaPasti(l.map(x => x.d)).valori, ob: obiettivo(a, g).energia });
  }
  const riga = (k: VoceConto['k'], rif: (ob: number | null) => number | null | undefined): VoceConto => {
    // Se un giorno non ha obiettivo, quel giorno non può stare solo da una parte del confronto.
    const r = somme.map(x => rif(x.ob));
    return {
      k,
      tot: somme.reduce((s, x) => s + (x.v[k] ?? 0), 0),
      rif: somme.length && r.every(x => x != null) ? r.reduce<number>((s, x) => s + x!, 0) : null,
    };
  };
  return {
    giorni: somme.length,
    voci: [
      riga('energia_kcal', ob => ob),
      riga('proteine_g', () => p.proteine_g),
      riga('carboidrati_g', ob => macroDi(p, ob).carboidrati),
      riga('grassi_g', ob => macroDi(p, ob).grassi),
      riga('fibra_g', ob => macroDi(p, ob).fibra),
    ],
  };
}

/** Sabato e domenica contro gli altri giorni. Servono almeno due giorni interi per parte. */
export function finesettimana(giorni: string[], v: (number | null)[], meta: boolean[]) {
  const l = giorni
    .map((g, i) => ({ fine: [0, 6].includes(dataDi(g).getDay()), v: meta[i] ? null : v[i] }))
    .filter((x): x is { fine: boolean; v: number } => x.v != null);
  const f = l.filter(x => x.fine).map(x => x.v),
    r = l.filter(x => !x.fine).map(x => x.v);
  return f.length < 2 || r.length < 2 ? null : { fine: media(f)!, feriali: media(r)! };
}
