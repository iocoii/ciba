// Portare acqua o caffeina a un totale scelto col dito. In più si segna un sorso, in meno si accorciano gli ultimi.
import { bereDel, nuovoId, type Archivio } from './calcoli.ts';
import type { Riga, Sorso } from './tipi.ts';

export type CosaBevi = 'acqua' | 'caffe';
type R = Riga<'sorso'>;
const mano = (id: string) => id.startsWith('mano-');
const kDi = (c: CosaBevi) => (c === 'acqua' ? 'ml' : 'caffeina_mg') as 'ml' | 'caffeina_mg';
const suoi = (a: Archivio, giorno: string, c: CosaBevi) =>
  a
    .tutte('sorso')
    .filter(s => s.d.giorno === giorno && (c === 'caffe' ? !!s.d.caffeina_mg : !s.d.caffeina_mg && s.d.ml > 0))
    .sort((x, y) => x.d.ora.localeCompare(y.d.ora) || x.agg - y.agg);

export function totaleBere(a: Archivio, giorno: string, c: CosaBevi) {
  const b = bereDel(a, giorno);
  const tot = Math.round(c === 'acqua' ? b.ml : b.caffeina);
  /** Sotto non si scende da qui: il resto sta dentro i pasti, o nel caffè. */
  const minimo = Math.max(0, Math.round(tot - suoi(a, giorno, c).reduce((s, r) => s + (r.d[kDi(c)] ?? 0), 0)));
  return { tot, minimo };
}

export function regolaBere(a: Archivio, giorno: string, c: CosaBevi, meta: number, ora: string, adesso: number): R[] {
  const { tot, minimo } = totaleBere(a, giorno, c);
  const k = kDi(c);
  let d = Math.round(Math.max(minimo, meta)) - tot;
  if (!d) return [];
  const l = suoi(a, giorno, c);
  const nuova = (r: R, d: Sorso, via?: boolean): R => ({
    ...r,
    d,
    agg: Math.max(adesso, r.agg + 1),
    ...(via ? { via } : {}),
  });
  if (d > 0) {
    // Chi aggiusta due volte di fila sta correggendo lo stesso sorso, non ne sta bevendo un altro.
    const u = l.at(-1);
    if (u && mano(u.id) && adesso - u.agg < 10 * 60_000) return [nuova(u, { ...u.d, [k]: (u.d[k] ?? 0) + d })];
    const s: Sorso =
      c === 'acqua' ? { giorno, ora, nome: 'Acqua', ml: d } : { giorno, ora, nome: 'Caffeina', ml: 0, caffeina_mg: d };
    return [{ t: 'sorso', id: `mano-${nuovoId()}`, agg: adesso, d: s }];
  }
  const r: R[] = [];
  for (const x of l.reverse()) {
    if (d >= 0) break;
    const v = x.d[k] ?? 0;
    const togli = Math.min(v, -d);
    d += togli;
    if (togli >= v) r.push(nuova(x, x.d, true));
    // Togliendo caffeina si accorcia anche quello che si è bevuto, in proporzione.
    else
      r.push(
        nuova(x, { ...x.d, [k]: v - togli, ...(c === 'caffe' ? { ml: Math.round((x.d.ml * (v - togli)) / v) } : {}) }),
      );
  }
  return r;
}
