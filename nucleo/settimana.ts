// La settimana passata, in poche cose vere: quanto, che cosa si è ripetuto, che cosa è mancato e una cosa sola da comprare.
import type { Archivio } from './calcoli.ts';
import { bereDel, dataDi, giornoDi, sommaPasti, spostaGiorno } from './calcoli.ts';
import { bandDi, pocoPortata } from './band.ts';
import { completo, obiettivo } from './corpo.ts';
import { consigli, dieta, famiglia, ripetuti, type Cibo, type Consiglio, type Dieta } from './spesa.ts';
import { gruppoDi } from './scaffale.ts';
import { daSola } from './ripete.ts';

export const lunediDi = (g: string) => spostaGiorno(g, -((dataDi(g).getDay() + 6) % 7));
export interface GiornoS {
  giorno: string;
  pasti: number;
  completo: boolean;
  proteine: number | null;
  kcal: number | null;
  obiettivo: number | null;
  futuro: boolean;
}
export interface Settimana {
  da: string;
  a: string;
  giorni: GiornoS[];
  segnati: number;
  completi: number;
  finita: boolean;
  /** le medie sono dei giorni completi; se non ce ne sono, `medie` è false e i numeri dicono solo quello che è segnato */ medie: boolean;
  proteine: number | null;
  kcal: number | null;
  rif: { proteine?: number; kcal: number | null };
  prima: { proteine: number; kcal: number } | null;
  diversi: number;
  diversiPrima: number | null;
  nuovi: string[];
  ripetuti: Cibo[];
  dieta: Dieta;
  acqua: number | null;
  caffeina: number | null;
  sonno: number | null;
  passi: number | null;
  peso: { kg: number; diff: number | null } | null;
  allenamenti: number;
  migliore?: GiornoS;
  consigli: Consiglio[];
}
const media = (l: (number | null | undefined)[]) => {
  const x = l.filter((v): v is number => v != null);
  return x.length ? x.reduce((s, v) => s + v, 0) / x.length : null;
};
const cibiDi = (a: Archivio, da: string, fino: string) => {
  const s = new Set<string>();
  for (const p of a.tutte('pasto'))
    if (p.d.giorno >= da && p.d.giorno <= fino)
      for (const v of p.d.voci) if (!['condimenti', 'bevande'].includes(gruppoDi(v.nome))) s.add(famiglia(v.nome));
  return s;
};

export function settimana(a: Archivio, lun: string, adesso = new Date()): Settimana {
  const oggi = giornoDi(adesso),
    dom = spostaGiorno(lun, 6),
    fino = dom < oggi ? dom : oggi;
  const g7 = Array.from({ length: 7 }, (_, i) => spostaGiorno(lun, i));
  const p = a.profilo();
  const uno = (giorno: string): GiornoS => {
    const ps = a.pastiDel(giorno);
    const v = ps.length ? sommaPasti(ps.map(x => x.d)).valori : null;
    return {
      giorno,
      pasti: ps.length,
      completo: ps.length > 0 && completo(a, giorno).si,
      proteine: v?.proteine_g ?? null,
      kcal: v?.energia_kcal ?? null,
      obiettivo: obiettivo(a, giorno, adesso).energia,
      futuro: giorno > oggi,
    };
  };
  const giorni = g7.map(uno),
    segnati = giorni.filter(x => x.pasti),
    interi = giorni.filter(x => x.completo);
  const conta = interi.length ? interi : segnati;
  const scorsa = Array.from({ length: 7 }, (_, i) => uno(spostaGiorno(lun, i - 7))).filter(x => x.completo);
  const qui = cibiDi(a, lun, fino),
    mai = cibiDi(a, '0000-00-00', spostaGiorno(lun, -1)),
    la = cibiDi(a, spostaGiorno(lun, -7), spostaGiorno(lun, -1));
  const d = dieta(a, fino, lun, 7);
  const vivi = g7.filter(x => x <= fino);
  const bev = vivi.map(x => bereDel(a, x)).filter(b => b.voci.length);
  const bd = vivi.map(x => bandDi(a, x));
  const pesi = a
    .tutte('peso')
    .map(x => x.d)
    .sort((x, y) => x.giorno.localeCompare(y.giorno));
  const kg = pesi.filter(x => x.giorno >= lun && x.giorno <= dom).at(-1);
  const vecchio = pesi.filter(x => x.giorno < lun && x.giorno >= spostaGiorno(lun, -21)).at(-1);
  return {
    da: lun,
    a: dom,
    giorni,
    segnati: segnati.length,
    completi: interi.length,
    finita: dom < oggi,
    medie: interi.length > 0,
    proteine: media(conta.map(x => x.proteine)),
    kcal: media(conta.map(x => x.kcal)),
    rif: { proteine: p.proteine_g, kcal: media(conta.map(x => x.obiettivo)) },
    prima:
      scorsa.length >= 2 && interi.length >= 2
        ? { proteine: media(scorsa.map(x => x.proteine))!, kcal: media(scorsa.map(x => x.kcal))! }
        : null,
    diversi: qui.size,
    diversiPrima: la.size || null,
    nuovi: mai.size ? [...qui].filter(x => !mai.has(x)) : [],
    ripetuti: ripetuti(d, 0.5),
    dieta: d,
    acqua: media(bev.map(b => b.ml || null)),
    caffeina: media(bev.map(b => b.caffeina)),
    sonno: media(bd.map(b => b?.sonno_min)),
    passi: media(bd.map(b => (pocoPortata(b) ? null : b?.passi))),
    allenamenti: a.tutte('attivita').filter(x => x.d.giorno >= lun && x.d.giorno <= dom).length,
    peso: kg ? { kg: kg.kg, diff: vecchio ? Math.round((kg.kg - vecchio.kg) * 10) / 10 : null } : null,
    migliore: interi.length > 1 ? interi.slice().sort((x, y) => (y.proteine ?? 0) - (x.proteine ?? 0))[0] : undefined,
    // Un consiglio ha senso solo per la settimana che viene, non per una di due mesi fa.
    consigli: dom >= spostaGiorno(oggi, -7) ? consigli(a, adesso, 3) : [],
  };
}

/** L'ultima settimana di cui vale la pena parlare adesso: dalla domenica sera è quella che finisce, fino a mercoledì quella appena finita. */
export function daRaccontare(a: Archivio, adesso = new Date()): string | null {
  const oggi = giornoDi(adesso),
    g = (adesso.getDay() + 6) % 7;
  const lun = g === 6 && adesso.getHours() >= 18 ? lunediDi(oggi) : g <= 2 ? spostaGiorno(lunediDi(oggi), -7) : null;
  if (!lun) return null;
  let n = 0;
  for (let i = 0; i < 7; i++) if (a.pastiDel(spostaGiorno(lun, i)).some(p => !daSola(p.id))) n++;
  return n >= 2 ? lun : null;
}

const N = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const e = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);
const minu = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Le frasi del riepilogo: le stesse nella notifica, nell'app e per gli agenti. */
export function frasi(s: Settimana): string[] {
  if (!s.segnati) return ['Nessun pasto segnato in questa settimana.'];
  const diff = s.prima && s.proteine != null ? Math.round(s.proteine - s.prima.proteine) : 0;
  return [
    s.proteine != null &&
      (s.medie
        ? `${N.format(s.proteine)} g di proteine al giorno${s.rif.proteine ? ` su ${N.format(s.rif.proteine)}` : ''}${Math.abs(diff) >= 3 ? `, ${Math.abs(diff)} ${diff > 0 ? 'più' : 'meno'} della settimana prima` : ''}.`
        : `${s.segnati === 1 ? 'Un giorno segnato, non completo' : `${s.segnati} giorni segnati, nessuno completo`}: le medie non dicono molto.`),
    `${s.diversi} cibi diversi${s.ripetuti.length ? `, e ${e(s.ripetuti.slice(0, 2).map(c => c.nome))} quasi ogni giorno` : ''}.`,
    s.dieta.mancano.length > 0 && `Sotto il riferimento: ${e(s.dieta.mancano.slice(0, 2).map(m => minu(m.nome)))}.`,
    s.dieta.troppo.length > 0 && `Sopra il consigliato: ${e(s.dieta.troppo.slice(0, 2).map(m => minu(m.nome)))}.`,
    s.consigli[0] && `Se fai la spesa: ${e(s.consigli.map(c => c.p.nome.toLowerCase()))}.`,
  ].filter((x): x is string => !!x);
}
