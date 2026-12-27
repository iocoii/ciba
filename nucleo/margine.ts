// Fra quanto e quanto può stare un totale. Gli estremi li ha dati il modello, pasto per pasto: qui si leggono e si sommano, non si inventano.
import { valoreVoce } from './calcoli.ts';
import type { Nutriente, Pasto, Voce } from './tipi.ts';

export interface Fascia {
  min: number;
  val: number;
  max: number;
}
const totale = (l: Voce[], n: Nutriente) => l.reduce((s, v) => s + (valoreVoce(v, n) ?? 0), 0);
const kcalDi = (l: Voce[]) => totale(l, 'energia_kcal');

/** Gli estremi di un alimento valgono solo se contengono la quantità e non coincidono. */
export const haMargine = (v: Voce) =>
  v.grammi > 0 && v.min != null && v.max != null && v.min <= v.grammi && v.max >= v.grammi && v.max > v.min;
function estremi(l: Voce[], n: Nutriente = 'energia_kcal') {
  let min = 0,
    max = 0,
    uno = false;
  for (const v of l) {
    const k = valoreVoce(v, n) ?? 0;
    const buoni = haMargine(v);
    if (buoni) uno = true;
    min += buoni ? (k * v.min!) / v.grammi : k;
    max += buoni ? (k * v.max!) / v.grammi : k;
  }
  return { min, max, uno };
}
const senza = ({ min: _a, max: _b, ...x }: Voce): Voce => x;
/** Una quantità cambiata a mano porta con sé il suo margine, in proporzione: il dubbio resta quello, su un piatto più grande o più piccolo. */
export function conGrammi(v: Voce, grammi: number): Voce {
  const x: Voce = { ...v, grammi, come: 'corretta' };
  if (!haMargine(v) || grammi <= 0) return senza(x);
  const q = grammi / v.grammi;
  return { ...x, min: Math.min(grammi, Math.round(v.min! * q)), max: Math.max(grammi, Math.round(v.max! * q)) };
}
/** Un estremo spostato a mano. Non passa mai dall'altra parte della stima; quando ci arrivano tutti e due, il margine non c'è più. */
export function conEstremo(v: Voce, lato: 'min' | 'max', g: number): Voce {
  const min = lato === 'min' ? Math.max(0, Math.min(v.grammi, g)) : haMargine(v) ? v.min! : v.grammi;
  const max = lato === 'max' ? Math.max(v.grammi, g) : haMargine(v) ? v.max! : v.grammi;
  return max > min ? { ...v, min, max } : senza(v);
}
export const senzaMargine = senza;
/** Un estremo del pasto intero spostato a mano. Con tutti e due sulla stima il pasto è certo, e si scrive così. */
export function pastoConEstremo(f: Fascia, lato: 'min' | 'max', kcal: number): { min: number; max: number } {
  const v = Math.round(f.val);
  const min = lato === 'min' ? Math.max(0, Math.min(v, Math.round(kcal))) : Math.min(v, Math.round(f.min));
  const max = lato === 'max' ? Math.max(v, Math.round(kcal)) : Math.max(v, Math.round(f.max));
  return { min, max };
}
/** Il margine del pasto dopo un ritocco agli alimenti: si sposta di quanto si sono spostati i loro estremi. */
export function margineDopo(m: Pasto['margine'], prima: Voce[], dopo: Voce[]): Pasto['margine'] {
  const a = estremi(prima),
    b = estremi(dopo);
  const v0 = kcalDi(prima),
    v1 = kcalDi(dopo);
  if (!m || v0 <= 0 || v1 <= 0) return undefined;
  // Detto certo a mano: resta certo se cambia la quantità, ma un margine rimesso su un alimento torna a contare.
  if (m.max - m.min < 1)
    return prima.length === dopo.length && prima.every((x, i) => x.grammi === dopo[i].grammi)
      ? undefined
      : { min: Math.round(v1), max: Math.round(v1) };
  if (a.uno && !b.uno) return undefined;
  const lo = a.uno ? m.min + b.min - a.min : (m.min * v1) / v0,
    hi = a.uno ? m.max + b.max - a.max : (m.max * v1) / v0;
  const r = { min: Math.round(Math.max(0, Math.min(v1, lo))), max: Math.round(Math.max(v1, hi)) };
  return r.max - r.min >= 5 ? r : undefined;
}

/** Il margine del pasto intero; se manca, quello delle quantità dei singoli alimenti. Null: nessuno l'ha stimato. */
export function fasciaPasto(p: Pick<Pasto, 'voci' | 'margine'>): Fascia | null {
  const val = kcalDi(p.voci);
  if (val <= 0) return null;
  const m = p.margine;
  // Estremi uguali: chi ha stimato è sicuro, e non c'è niente da disegnare.
  if (m && m.min <= val + 1 && m.max >= val - 1) return m.max - m.min < 1 ? null : { min: m.min, val, max: m.max };
  const e = estremi(p.voci);
  return e.uno ? { min: e.min, val, max: e.max } : null;
}
/**
 * Lo stesso dubbio, visto da un altro nutriente. Se non si sa quanto pollo c'era, non si sa neanche quante proteine; se il dubbio è
 * sull'olio ballano i grassi e le proteine stanno ferme. Quindi il margine viene dagli alimenti incerti, non da una percentuale uguale per tutti.
 * Quello del pasto intero comanda: se è più stretto della somma stringe anche qui, se è più largo la parte in più si divide in proporzione.
 */
export function fasciaDi(p: Pick<Pasto, 'voci' | 'margine'>, n: Nutriente): Fascia | null {
  const f = fasciaPasto(p);
  if (!f || n === 'energia_kcal') return f;
  const val = totale(p.voci, n);
  if (val <= 0) return null;
  const e = estremi(p.voci),
    x = estremi(p.voci, n);
  const lato = (pasto: number, somma: number, suo: number) =>
    pasto <= somma ? (somma > 0 ? (suo * pasto) / somma : 0) : suo + (val * (pasto - somma)) / f.val;
  return {
    min: Math.max(0, val - lato(f.val - f.min, f.val - e.min, val - x.min)),
    val,
    max: val + lato(f.max - f.val, e.max - f.val, x.max - val),
  };
}
/** Il giorno: la somma dei pasti. Un pasto senza margine conta per quello che dice, senza allargare né stringere. */
export function fasciaGiorno(pasti: Pick<Pasto, 'voci' | 'margine'>[], n: Nutriente = 'energia_kcal'): Fascia | null {
  const f = pasti.map(p => fasciaDi(p, n));
  if (!f.some(x => x)) return null;
  const s = { min: 0, val: 0, max: 0 };
  pasti.forEach((p, i) => {
    const k = totale(p.voci, n);
    s.min += f[i]?.min ?? k;
    s.val += k;
    s.max += f[i]?.max ?? k;
  });
  return s;
}

/** Vitamine e minerali: cambiano molto da un campione all'altro dello stesso cibo, e su questo nessuno ha stimato un margine. */
export const incerto = (n: Nutriente) => /_[mu]g$/.test(n) && n !== 'caffeina_mg';
const SCATTI = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10];
/** A scatti larghi quanto il dubbio: 437 è «circa 450», non 437. */
export function aSpanne(x: number): number {
  if (x <= 0) return 0;
  const d = 10 ** Math.floor(Math.log10(x));
  const q = x / d;
  return Number((SCATTI.reduce((b, s) => (Math.abs(s - q) < Math.abs(b - q) ? s : b)) * d).toPrecision(3));
}
/** Da quanto in giù si può dire che manca: per una vitamina il 10% in meno non vuol dire niente. */
export const SOTTO = (n: Nutriente) => (incerto(n) ? 0.25 : 0.1);
