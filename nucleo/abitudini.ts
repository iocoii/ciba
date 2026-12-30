// Quello che Ciba può capire dalle abitudini senza chiedere a nessuno: che cosa ci sta nel prossimo pasto, e a che ora ricordarlo.
import { giornoDi, oraSolita, sommaPasti, spostaGiorno, type Archivio } from './calcoli.ts';
import { obiettivo } from './corpo.ts';
import { allergieIn } from './persona.ts';
import type { Momento, Riga } from './tipi.ts';

export interface CiSta {
  momento: 'pranzo' | 'cena';
  /** kcal e proteine che spettano a quel pasto, non a tutto il resto della giornata */ kcal: number;
  proteine: number;
  tuoi: { r: Riga<'pasto'>; kcal: number; proteine: number }[];
}
/**
 * Di quanto un piatto può stare sotto o sopra lo spazio rimasto. Dipende da che cosa vuole: a chi dimagrisce non si
 * propone un piatto che lo fa sforare, a chi vuole crescere non se ne propone uno scarso.
 */
export const tolleranza = (ritmo = 0): [number, number] =>
  ritmo < 0 ? [0.3, 0.05] : ritmo > 0 ? [0.1, 0.3] : [0.2, 0.2];
const media = (l: number[]) => l.reduce((s, x) => s + x, 0) / l.length;
/**
 * All'ora di pranzo o di cena, se quel pasto non c'è ancora: quanto resta, e quali dei suoi piatti ci stanno.
 * Tace se non c'è un obiettivo, se la giornata è vuota e quindi non si sa niente, e se resta poco: non si dice mai di saltare un pasto.
 */
export function ciSta(a: Archivio, adesso = new Date()): CiSta | null {
  const oggi = giornoDi(adesso),
    h = adesso.getHours() + adesso.getMinutes() / 60;
  const fatti = a.pastiDel(oggi);
  const c = (m: Momento) => fatti.some(p => p.d.momento === m);
  const momento = h >= 11 && h < 15 && !c('pranzo') ? 'pranzo' : h >= 17.5 && h < 22.5 && !c('cena') ? 'cena' : null;
  // Senza il pranzo di oggi, a cena non si può sapere quanto resta: manca, o non l'ha segnato?
  if (!momento || !fatti.length || (momento === 'cena' && !c('pranzo'))) return null;
  const ob = obiettivo(a, oggi, adesso).energia;
  if (!ob) return null;
  const v = sommaPasti(fatti.map(p => p.d)).valori;
  const da = spostaGiorno(oggi, -60);
  const storia = a.tutte('pasto').filter(p => p.d.giorno >= da && p.d.giorno < oggi && p.d.voci.length);
  const kc = (p: Riga<'pasto'>) => sommaPasti([p.d]).valori;
  // A pranzo non si offre tutto quello che resta: la cena ha la sua parte, quella che le dà di solito.
  let quota = 1;
  if (momento === 'pranzo') {
    const di = (m: Momento) => storia.filter(p => p.d.momento === m).map(p => kc(p).energia_kcal ?? 0);
    const pr = di('pranzo'),
      ce = di('cena');
    quota = pr.length >= 4 && ce.length >= 4 ? media(pr) / (media(pr) + media(ce)) : 0.5;
  }
  const kcal = (ob - (v.energia_kcal ?? 0)) * quota;
  const p = a.profilo();
  const proteine = Math.max(0, ((p.proteine_g ?? 0) - (v.proteine_g ?? 0)) * quota);
  // Se resta molto meno di un suo pasto normale non si dice niente: sarebbe un invito a mangiare troppo poco.
  const suoi = storia.filter(x => x.d.momento === momento).map(x => kc(x).energia_kcal ?? 0);
  if (kcal < Math.max(350, suoi.length >= 4 ? media(suoi) * 0.7 : 0)) return null;
  const recenti = new Set([...fatti, ...a.pastiDel(spostaGiorno(oggi, -1))].map(x => x.d.titolo.toLowerCase()));
  const visti = new Set<string>();
  const [sotto, sopra] = tolleranza(p.ritmo_kg);
  const tuoi = storia
    .filter(x => ['pranzo', 'cena'].includes(x.d.momento))
    .sort((x, y) => y.d.giorno.localeCompare(x.d.giorno))
    .filter(x => {
      const t = x.d.titolo.toLowerCase();
      if (visti.has(t) || recenti.has(t)) return false;
      visti.add(t);
      return !x.d.voci.some(z => allergieIn(p, z.nome, a.prendi('alimento', z.alimento)?.d.allergeni).length);
    })
    .map(r => ({ r, kcal: kc(r).energia_kcal ?? 0, proteine: kc(r).proteine_g ?? 0 }))
    .filter(x => x.kcal >= kcal * (1 - sotto) && x.kcal <= kcal * (1 + sopra))
    .map(x => ({
      ...x,
      male: Math.abs(x.kcal - kcal) / kcal + (proteine > 10 ? Math.max(0, proteine - x.proteine) / proteine : 0) * 0.7,
    }))
    .sort((x, y) => x.male - y.male)
    .slice(0, 2)
    .map(({ male: _, ...x }) => x);
  return { momento, kcal: Math.round(kcal / 10) * 10, proteine: Math.round(proteine), tuoi };
}

const min = (o: string) => Number(o.slice(0, 2)) * 60 + Number(o.slice(3, 5));
const ora = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export interface Ritocco {
  k: Momento;
  /** l'ora nuova, venti minuti dopo quella solita; assente se quel pasto non lo segna mai */ ora?: string;
  solita?: string;
}
/** I promemoria che non somigliano a come mangia davvero. Servono almeno cinque pasti di quel tipo, o due settimane senza neanche uno. */
export function ritocchi(a: Archivio, l: { k: Momento; ora: string; si: boolean }[], adesso = new Date()): Ritocco[] {
  const oggi = giornoDi(adesso);
  const due = a.tutte('pasto').filter(p => p.d.giorno > spostaGiorno(oggi, -15) && p.d.giorno <= oggi);
  const giorni = new Set(due.map(p => p.d.giorno)).size;
  return l
    .filter(x => x.si)
    .flatMap((x): Ritocco[] => {
      const n = a.tutte('pasto').filter(p => p.d.momento === x.k).length;
      if (giorni >= 10 && !due.some(p => p.d.momento === x.k)) return [{ k: x.k }];
      if (n < 5) return [];
      const s = oraSolita(a, x.k);
      const nuova = Math.min(23 * 60 + 45, Math.round((min(s) + 20) / 5) * 5);
      return Math.abs(nuova - min(x.ora)) >= 30 ? [{ k: x.k, ora: ora(nuova), solita: s }] : [];
    });
}
