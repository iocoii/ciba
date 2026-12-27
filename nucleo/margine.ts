// Fra quanto e quanto può stare un totale. Gli estremi li ha dati il modello, pasto per pasto: qui si leggono e si sommano, non si inventano.
import { valoreVoce } from './calcoli.ts';
import type { Margini, Nutriente, Pasto, Voce } from './tipi.ts';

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
type ConMargini = Pick<Pasto, 'voci' | 'margine' | 'margini'>;
/**
 * Fra quanto e quanto può stare un nutriente del pasto. Lo dice chi ha stimato il pasto, in `margini`. Nei pasti segnati prima che il JSON
 * lo chiedesse si ricava dagli alimenti incerti: se il dubbio è sull'olio ballano i grassi e le proteine stanno ferme.
 */
export function fasciaDi(p: ConMargini, n: Nutriente): Fascia | null {
  const f = fasciaPasto(p);
  if (n === 'energia_kcal') return f;
  const val = totale(p.voci, n);
  const m = p.margini?.[n];
  const poco = val * 0.005;
  if (m && m[1] > 0 && m[0] <= val + poco && m[1] >= val - poco)
    return m[1] - m[0] <= poco ? null : { min: Math.min(m[0], val), val, max: Math.max(m[1], val) };
  if (!f || val <= 0) return null;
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

// ---- i margini degli altri nutrienti seguono quello che si tocca ----
const cambia = (m: Margini | undefined, f: (n: Nutriente, x: [number, number]) => [number, number] | null) => {
  const l = Object.entries(m ?? {}).flatMap(([n, x]) => {
    const y = f(n as Nutriente, x);
    return y ? [[n, [Math.max(0, y[0]), y[1]]] as const] : [];
  });
  return l.length ? (Object.fromEntries(l) as Margini) : undefined;
};
/** Gli alimenti sono cambiati: ogni margine cresce o cala con il suo totale. */
export const marginiDopo = (m: Margini | undefined, prima: Voce[], dopo: Voce[]) =>
  cambia(m, (n, [lo, hi]) => {
    const v0 = totale(prima, n),
      v1 = totale(dopo, n);
    if (v0 <= 0) return v1 > 0 ? null : [lo, hi];
    // Un margine spostato su un alimento sposta anche questi, di quanto pesa quell'alimento qui dentro.
    const a = estremi(prima, n),
      b = estremi(dopo, n),
      q = v1 / v0;
    const [giu, su] = a.uno && b.uno ? [b.min - a.min * q, b.max - a.max * q] : [0, 0];
    return [Math.min(v1, lo * q + giu), Math.max(v1, hi * q + su)];
  });
/** Il margine delle calorie tirato a mano: gli altri si allargano o si stringono nella stessa misura. Pasto certo, tutto certo. */
export const marginiCon = (m: Margini | undefined, voci: Voce[], prima: Fascia, dopo: { min: number; max: number }) => {
  const giu = prima.val - prima.min > 0 ? (prima.val - dopo.min) / (prima.val - prima.min) : 1,
    su = prima.max - prima.val > 0 ? (dopo.max - prima.val) / (prima.max - prima.val) : 1;
  return cambia(m, (n, [lo, hi]) => {
    const v = totale(voci, n);
    return [v - (v - lo) * Math.max(0, giu), v + (hi - v) * Math.max(0, su)];
  });
};
