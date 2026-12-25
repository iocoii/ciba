// Quando i giorni chiusi dicono che si mangia troppo poco, o spesso tantissimo, Ciba lo dice e indica a chi chiedere aiuto.
// Non è una diagnosi: nessun criterio clinico si misura in calorie, e un disturbo c'è anche con numeri normali. Le soglie sono scelte
// di Ciba, prudenti: contano solo i giorni completi, e l'incertezza della stima va sempre a favore di chi ha mangiato.
//   poco   sotto il 90% di quello che il corpo spende da fermo, anche contando il massimo del margine, 4 giorni negli ultimi 7.
//          Con un peso già sotto IMC 18,5 (la soglia OMS del sottopeso) bastano 3 giorni.
//   tanto  oltre 1,6 volte il consumo, anche contando il minimo: 4 giorni in 28 e in almeno 3 settimane diverse. Il DSM-5 parla di
//          abbuffate una volta a settimana per tre mesi: qui ci si ferma prima, e il perdere il controllo si chiede, non si suppone.
//   peso   sotto IMC 16 (magrezza grave per l'OMS), oppure sottopeso e intanto si scende: 5% in meno in tre mesi, o si vuole dimagrire.
//          Un corpo magro da sempre e stabile non riceve avvisi.
//   onde   3 giorni di «poco» e 3 di «tanto» in due settimane.
import contatti from './contatti.json' with { type: 'json' };
import type { Archivio } from './calcoli.ts';
import { giornoDi, sommaPasti, spostaGiorno, ultimoPeso } from './calcoli.ts';
import { completo, movimento } from './corpo.ts';
import { fasciaGiorno } from './margine.ts';
import { consumoFormula, etaDi, magrezza, riposoFormula } from './persona.ts';

export interface Riguardo {
  tipo: 'poco' | 'tanto' | 'onde' | 'peso';
  giorni: string[];
  /** qualcuno di questi giorni è completo solo perché ci sono pranzo e cena, non perché l'ha detto lui */ supposti: boolean;
}
/** Senza peso, altezza, età e sesso resta solo quello che è poco per chiunque: 800 kcal, il confine delle diete da seguire col medico. */
const POCO_PER_TUTTI = 800;

function soglie(a: Archivio, giorno: string) {
  const p = a.profilo(),
    adesso = new Date();
  const kg = ultimoPeso(a, giorno)?.kg;
  const m2 = p.altezza_cm ? (p.altezza_cm / 100) ** 2 : undefined;
  // Le formule tacciono per i minorenni e in gravidanza. Lì serve di più, non di meno: come minimo prudente vale quello di un adulto.
  const adulto = {
    ...p,
    gravidanza: false,
    ...((etaDi(p, adesso) ?? 18) < 18 ? { anno_nascita: adesso.getFullYear() - 18 } : {}),
  };
  // Chi pesa molto spende di più anche da fermo, e una dieta seria può stare sotto: si conta al massimo il peso di un IMC 25.
  const riposo = riposoFormula(adulto, kg && m2 ? Math.min(kg, 25 * m2) : undefined, adesso);
  return {
    poco: riposo ? riposo * 0.9 : POCO_PER_TUTTI,
    consumo: consumoFormula(adulto, kg, adesso),
    magro: !!p.anno_nascita && !!magrezza(p, kg, adesso),
  };
}

/** Conta solo una pesata degli ultimi due mesi: di una vecchia non si sa se vale ancora. */
function pesoBasso(a: Archivio, oggi: string, adesso: Date): boolean {
  const p = a.profilo(),
    u = ultimoPeso(a, oggi);
  if (!u || u.giorno <= spostaGiorno(oggi, -60)) return false;
  const m = magrezza(p, u.kg, adesso);
  if (m !== 'sotto') return m === 'grave';
  const prima = a
    .tutte('peso')
    .filter(x => x.d.giorno > spostaGiorno(oggi, -90) && x.d.giorno <= spostaGiorno(u.giorno, -14))
    .map(x => x.d.kg);
  return (p.ritmo_kg ?? 0) < 0 || (!!prima.length && u.kg <= Math.max(...prima) * 0.95);
}

export function riguardo(a: Archivio, adesso = new Date()): Riguardo | null {
  const oggi = giornoDi(adesso);
  const s = soglie(a, oggi);
  const poco: string[] = [],
    tanto: string[] = [];
  const supposto = new Set<string>();
  for (let i = 0; i < 28; i++) {
    const g = spostaGiorno(oggi, -i);
    const c = completo(a, g);
    // Oggi conta solo se l'ha chiuso lui: dopo cena può mancare ancora qualcosa.
    if (!c.si || (!i && !c.detto)) continue;
    const pasti = a.pastiDel(g).map(x => x.d);
    const val = sommaPasti(pasti).valori.energia_kcal;
    if (!pasti.length || val == null) continue;
    if (!c.detto) supposto.add(g);
    const f = fasciaGiorno(pasti);
    if (Math.max(val, f?.max ?? 0) < s.poco) poco.push(g);
    else if (s.consumo && Math.min(val, f?.min ?? val) > 1.6 * s.consumo + Math.max(0, movimento(a, g, adesso).extra))
      tanto.push(g);
  }
  const da = (l: string[], n: number) => l.filter(g => g > spostaGiorno(oggi, -n));
  const di = (tipo: Riguardo['tipo'], giorni: string[]): Riguardo => ({
    tipo,
    giorni,
    supposti: giorni.some(g => supposto.has(g)),
  });
  const p7 = da(poco, 7),
    p14 = da(poco, 14),
    t14 = da(tanto, 14);
  if (p14.length >= 3 && t14.length >= 3) return di('onde', [...p14, ...t14]);
  if (p7.length >= (s.magro ? 3 : 4)) return di('poco', p7);
  if (pesoBasso(a, oggi, adesso)) return di('peso', []);
  const settimane = new Set(tanto.map(g => [7, 14, 21, 28].find(n => g > spostaGiorno(oggi, -n))));
  if (tanto.length >= 4 && settimane.size >= 3) return di('tanto', tanto);
  return null;
}

/** Dopo «Ho letto» tace per un po', e se continua lo ridice. A chi è già seguito, o dice che non è il suo caso, lo ridice dopo due mesi. */
export function daDire(a: Archivio, adesso = new Date()): Riguardo | null {
  const oggi = giornoDi(adesso);
  const tace = (id: string, giorni: number) => {
    const v = a.prendi('visto', id)?.d.giorno;
    return !!v && v > spostaGiorno(oggi, -giorni);
  };
  if (tace('riguardo-no', 60)) return null;
  const r = riguardo(a, adesso);
  return r && !tace(`riguardo-${r.tipo}`, r.tipo === 'poco' || r.tipo === 'peso' ? 14 : 28) ? r : null;
}

// ---- a chi chiedere ----
export interface Contatto {
  nome: string;
  tel?: string;
  /** come lo dice chi risponde, già nella sua lingua */ dice?: string;
  sito: string;
}
/** I contatti sono scritti nella lingua di chi risponde e non si traducono. `controllati` dice quando: vanno riguardati a ogni versione. */
export const CONTATTI = contatti.paesi as Record<string, { emergenza: string; chi: Contatto[] }>;
export const ALTRI_PAESI = 'https://findahelpline.com/topics/eating-body-image';
/** Il paese viene dalla regione del telefono («en-US»), non dalla lingua di Ciba. Se non si sa, si guarda la lingua; l'inglese da solo non dice dove sei. */
export function paeseDi(lingue: readonly string[]): string | null {
  for (const l of lingue) {
    const r = /[-_]([A-Za-z]{2})\b/.exec(l)?.[1].toUpperCase();
    if (r) return r in CONTATTI ? r : null;
  }
  const s = lingue[0]?.slice(0, 2).toUpperCase();
  return s && s !== 'EN' && s in CONTATTI ? s : null;
}
