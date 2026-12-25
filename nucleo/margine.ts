// Fra quanto e quanto può stare un totale. Gli estremi li ha dati il modello, pasto per pasto: qui si leggono e si sommano, non si inventano.
import { valoreVoce } from './calcoli.ts';
import type { Pasto, Voce } from './tipi.ts';

export interface Fascia {
  min: number;
  val: number;
  max: number;
}
const kcalDi = (l: Voce[]) => l.reduce((s, v) => s + (valoreVoce(v, 'energia_kcal') ?? 0), 0);

/** Il margine del pasto intero; se manca, quello delle quantità dei singoli alimenti. Null: nessuno l'ha stimato. */
export function fasciaPasto(p: Pick<Pasto, 'voci' | 'margine'>): Fascia | null {
  const val = kcalDi(p.voci);
  if (val <= 0) return null;
  if (p.margine && p.margine.min <= val && p.margine.max >= val) return { min: p.margine.min, val, max: p.margine.max };
  let min = 0,
    max = 0,
    uno = false;
  for (const v of p.voci) {
    const k = valoreVoce(v, 'energia_kcal') ?? 0;
    const buoni =
      v.grammi > 0 && v.min != null && v.max != null && v.min <= v.grammi && v.max >= v.grammi && v.max > v.min;
    if (buoni) uno = true;
    min += buoni ? (k * v.min!) / v.grammi : k;
    max += buoni ? (k * v.max!) / v.grammi : k;
  }
  return uno ? { min, val, max } : null;
}
/** Il giorno: la somma dei pasti. Un pasto senza margine conta per quello che dice, senza allargare né stringere. */
export function fasciaGiorno(pasti: Pick<Pasto, 'voci' | 'margine'>[]): Fascia | null {
  const f = pasti.map(p => fasciaPasto(p));
  if (!f.some(x => x)) return null;
  const s = { min: 0, val: 0, max: 0 };
  pasti.forEach((p, i) => {
    const k = kcalDi(p.voci);
    s.min += f[i]?.min ?? k;
    s.val += k;
    s.max += f[i]?.max ?? k;
  });
  return s;
}
