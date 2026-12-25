// Lo stesso cibo scritto in due modi. Al momento di aggiungerlo si riconosce da solo; quelli già entrati si uniscono con un tocco.
import type { Archivio } from './calcoli.ts';
import type { Alimento, Riga, Valori, Voce } from './tipi.ts';

const VUOTE = new Set([
  'di',
  'del',
  'della',
  'dei',
  'al',
  'alla',
  'allo',
  'alle',
  'ai',
  'con',
  'e',
  'in',
  'a',
  'da',
  'il',
  'la',
  'un',
  'una',
  'd',
  'l',
  'all',
]);
const parole = (s: string) =>
  [
    ...new Set(
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .split(/[^a-z0-9%]+/)
        .filter(w => w && !VUOTE.has(w))
        // singolare e plurale: mela e mele, uovo e uova
        .map(w => (w.length > 3 ? w.replace(/[aeio]+$/, '') : w)),
    ),
  ].sort();
const vicini = (a: Valori, b: Valori, quanto: number) => {
  const x = a.energia_kcal,
    y = b.energia_kcal;
  if (x == null || y == null) return false;
  return (
    Math.abs(x - y) <= Math.max(8, Math.max(x, y) * quanto) &&
    (a.proteine_g == null || b.proteine_g == null || Math.abs(a.proteine_g - b.proteine_g) <= 3)
  );
};
const incompatibili = (a: Alimento, b: Alimento) => !!a.codice && !!b.codice && a.codice !== b.codice;

/** Un alimento che c'è già, con le stesse parole in un altro ordine o al plurale, e valori che tornano. */
export function gemello(a: Archivio, nome: string, per100: Valori): string | undefined {
  const k = parole(nome).join(' ');
  if (!k) return;
  const haValori = per100.energia_kcal != null;
  return a
    .tutte('alimento')
    .find(r => parole(r.d.nome).join(' ') === k && (!haValori || vicini(r.d.per100, per100, 0.15)))?.id;
}
export interface Doppione {
  tieni: string;
  via: string;
  nomi: [string, string];
}
const PESO: Partial<Record<Alimento['fonte'], number>> = { corretta: 4, etichetta: 4, catalogo: 2 };
/** Da proporre: stesse parole, oppure una parola in più e valori quasi identici. Cotto e crudo hanno calorie lontane, e restano due. */
export function doppioni(a: Archivio): Doppione[] {
  const volte = new Map<string, number>();
  for (const p of a.tutte('pasto')) for (const v of p.d.voci) volte.set(v.alimento, (volte.get(v.alimento) ?? 0) + 1);
  const l = a
    .tutte('alimento')
    .map(r => ({ id: r.id, d: r.d, w: parole(r.d.nome), n: (volte.get(r.id) ?? 0) + 100 * (PESO[r.d.fonte] ?? 1) }))
    .filter(x => x.w.length)
    .sort((x, y) => y.n - x.n || x.id.localeCompare(y.id));
  const presi = new Set<string>();
  const out: Doppione[] = [];
  l.forEach((x, i) => {
    if (presi.has(x.id)) return;
    for (const y of l.slice(i + 1)) {
      if (presi.has(y.id) || incompatibili(x.d, y.d) || !!x.d.bevanda !== !!y.d.bevanda) continue;
      const [corte, lunghe] = x.w.length <= y.w.length ? [x.w, y.w] : [y.w, x.w];
      const uguali = corte.length === lunghe.length && corte.every(w => lunghe.includes(w));
      const quasi = corte.length >= 2 && lunghe.length === corte.length + 1 && corte.every(w => lunghe.includes(w));
      if (!(uguali && vicini(x.d.per100, y.d.per100, 0.15)) && !(quasi && vicini(x.d.per100, y.d.per100, 0.04)))
        continue;
      presi.add(y.id);
      out.push({ tieni: x.id, via: y.id, nomi: [x.d.nome, y.d.nome] });
    }
  });
  return out;
}
/** Le righe che uniscono: i pasti già segnati puntano a quello che resta e tengono i loro numeri. */
export function unisci(a: Archivio, l: Doppione[], adesso = Date.now()): Riga[] {
  const verso = new Map(l.map(x => [x.via, x.tieni]));
  const righe: Riga[] = [];
  const nuova = <T extends Riga>(r: T, d: T['d']) => righe.push({ ...r, d, agg: Math.max(adesso, r.agg + 1) } as Riga);
  const voci = (vs: Voce[]) =>
    vs.map(v => {
      const id = verso.get(v.alimento);
      return id ? { ...v, alimento: id, nome: a.prendi('alimento', id)?.d.nome ?? v.nome } : v;
    });
  const tocca = (vs?: Voce[]) => !!vs?.some(v => verso.has(v.alimento));
  for (const r of a.tutte('pasto')) if (tocca(r.d.voci)) nuova(r, { ...r.d, voci: voci(r.d.voci) });
  for (const r of a.tutte('ripete')) if (tocca(r.d.voci)) nuova(r, { ...r.d, voci: voci(r.d.voci!) });
  for (const r of a.tutte('avanzo')) if (tocca(r.d.voci)) nuova(r, { ...r.d, voci: voci(r.d.voci) });
  for (const x of l) {
    const r = a.prendi('alimento', x.via);
    if (r) righe.push({ ...r, via: true, agg: Math.max(adesso, r.agg + 1) });
  }
  return righe;
}
