// Legge il JSON che arriva da un LLM o da una chat qualsiasi, anche se è scritto male,
// e lo porta sempre alla stessa forma. È l'unica porta d'ingresso dei dati.
import { inItaliano } from './lingua.ts';
import type { PianoLetto } from './idea.ts';
import type { ComeQuantita, Domanda, Margini, Momento, Nutriente, Valori } from './tipi.ts';
import { MOMENTI, NUTRIENTI } from './tipi.ts';
import { leggiSpesa } from './dispensa.ts';
import { energiaDaMacro, giornoDi, momentoDa, oraDi, spostaGiorno, giornoVero } from './calcoli.ts';

export class ErroreJson extends Error {}

/** Il primo oggetto o lista JSON dentro un testo qualsiasi, riparando gli errori più comuni. */
export function trovaJson(testo: string): unknown {
  const t = testo.replace(/^\uFEFF/, '').trim();
  try {
    const x = JSON.parse(t);
    if (x && typeof x === 'object') return x;
  } catch {
    /* si prova a cercarlo dentro */
  }
  const candidati: string[] = [];
  for (const m of t.matchAll(/```(?:json|JSON)?\s*([\s\S]*?)(?:```|$)/g)) candidati.push(m[1]);
  candidati.push(t);
  for (const c of candidati)
    for (let i = 0; i < c.length; i++) {
      if (c[i] !== '{' && c[i] !== '[') continue;
      const pezzo = bilanciato(c.slice(i));
      for (const prova of [pezzo, ripara(pezzo)]) {
        try {
          const x = JSON.parse(prova);
          if (
            x &&
            typeof x === 'object' &&
            (Array.isArray(x) ? x.some(e => e && typeof e === 'object') : Object.keys(x).length)
          )
            return x;
        } catch {
          /* prossimo tentativo */
        }
      }
    }
  throw new ErroreJson('Qui dentro non trovo un JSON leggibile.');
}

function bilanciato(s: string): string {
  const pila: string[] = [];
  let stringa = false,
    escape = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (stringa) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') stringa = false;
      continue;
    }
    if (c === '"') stringa = true;
    else if (c === '{' || c === '[') pila.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') {
      pila.pop();
      if (!pila.length) return s.slice(0, i + 1);
    }
  }
  // Risposta tagliata a metà: si chiude quello che era rimasto aperto.
  return s.replace(/[,:]\s*$/, '') + (stringa ? '"' : '') + pila.reverse().join('');
}

function ripara(s: string): string {
  return s
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’](?=\s*[:,}\]])|(?<=[{,[:]\s*)[‘’]/g, '"')
    .replace(/(^|[^:"\\])\/\/[^\n"]*$/gm, '$1')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/([{,]\s*)([A-Za-z_][\w]*)(\s*:)/g, '$1"$2"$3')
    .replace(/:\s*'([^'\n]*)'/g, ': "$1"')
    .replace(/:\s*(?:NaN|undefined|None|n\/?d)\b/gi, ': null')
    .replace(/:\s*True\b/g, ': true')
    .replace(/:\s*False\b/g, ': false')
    .replace(/,(\s*[}\]])/g, '$1');
}

type O = Record<string, unknown>;
const ogg = (x: unknown): O | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as O) : null);
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : x == null ? [] : [x]);
const str = (x: unknown): string | undefined =>
  typeof x === 'string' && x.trim() ? x.trim() : typeof x === 'number' ? String(x) : undefined;
const norma = (k: string) =>
  k
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/** «12,5 g», «~200», «150-200» → numeri. */
export function numero(x: unknown): { v: number; min?: number; max?: number } | null {
  if (typeof x === 'number') return Number.isFinite(x) && x >= 0 ? { v: x } : null;
  // Un numero negativo non è una quantità: «-12 g» non diventa 12.
  if (typeof x !== 'string' || /^\s*[-−]\s*\d/.test(x)) return null;
  const ns = [
    ...x
      // «1.250» sono milleduecentocinquanta, «0.125» no.
      .replace(/(?<![\d.])([1-9]\d{0,2})((?:\.\d{3})+)(?![\d.])/g, (_, a, b) => a + b.replaceAll('.', ''))
      .replace(/(\d),(\d)/g, '$1.$2')
      .matchAll(/\d+(?:\.\d+)?/g),
  ].map(m => Number(m[0]));
  if (!ns.length) return null;
  if (ns.length > 1 && /\d\s*(?:-|–|—|a|to|e)\s*\d/.test(x) && ns[1] > ns[0])
    return { v: (ns[0] + ns[1]) / 2, min: ns[0], max: ns[1] };
  return { v: ns[0] };
}

const ALIAS: Record<string, Nutriente> = {};
const alias = (k: Nutriente, ...nomi: string[]) => {
  for (const n of [k, ...nomi]) ALIAS[n] = k;
};
alias(
  'energia_kcal',
  'energia',
  'kcal',
  'calorie',
  'calorie_kcal',
  'calories',
  'energy',
  'energy_kcal',
  'calories_kcal',
  'cal',
);
alias('proteine_g', 'proteine', 'protein', 'proteins', 'protein_g', 'proteins_g', 'prot');
alias(
  'carboidrati_g',
  'carboidrati',
  'carbs',
  'carb',
  'carbs_g',
  'carb_g',
  'carbohydrates',
  'carbohydrates_g',
  'carbo',
  'glucidi',
);
alias('zuccheri_g', 'zuccheri', 'sugar', 'sugars', 'sugar_g', 'sugars_g', 'di_cui_zuccheri');
alias('grassi_g', 'grassi', 'fat', 'fats', 'fat_g', 'fats_g', 'total_fat', 'total_fat_g', 'lipidi');
alias(
  'saturi_g',
  'saturi',
  'grassi_saturi',
  'grassi_saturi_g',
  'saturated_fat',
  'saturated_fat_g',
  'di_cui_saturi',
  'sat_fat',
);
alias('fibra_g', 'fibra', 'fibre', 'fibre_g', 'fiber', 'fiber_g', 'dietary_fiber');
alias('alcol_g', 'alcol', 'alcool', 'alcohol', 'alcohol_g');
alias('calcio_mg', 'calcio', 'calcium', 'calcium_mg');
alias('ferro_mg', 'ferro', 'iron', 'iron_mg');
alias('magnesio_mg', 'magnesio', 'magnesium', 'magnesium_mg');
alias('potassio_mg', 'potassio', 'potassium', 'potassium_mg');
alias('zinco_mg', 'zinco', 'zinc', 'zinc_mg');
alias('sodio_mg', 'sodio', 'sodium', 'sodium_mg');
alias('vitamina_a_ug', 'vitamina_a', 'vitamin_a', 'vitamin_a_ug', 'vitamin_a_mcg', 'vitamina_a_mcg', 'vita_ug');
alias('vitamina_c_mg', 'vitamina_c', 'vitamin_c', 'vitamin_c_mg', 'vitc_mg');
alias('vitamina_d_ug', 'vitamina_d', 'vitamin_d', 'vitamin_d_ug', 'vitamin_d_mcg', 'vitamina_d_mcg', 'vitd_ug');
alias(
  'vitamina_b12_ug',
  'vitamina_b12',
  'vitamin_b12',
  'vitamin_b12_ug',
  'vitamin_b12_mcg',
  'vitamina_b12_mcg',
  'b12',
  'vitb12_ug',
);
alias('caffeina_mg', 'caffeina', 'caffeine', 'caffeine_mg');
alias('folato_ug', 'folato', 'folati', 'folati_ug', 'folate', 'folate_ug', 'folate_mcg', 'acido_folico');

function nutrienti(o: O | null, scala = 1): Valori {
  const v: Valori = {};
  if (!o) return v;
  for (const [k0, x] of Object.entries(o)) {
    const k = norma(k0);
    const n = numero(x)?.v;
    if (n == null) continue;
    if (k === 'sale_g' || k === 'sale' || k === 'salt' || k === 'salt_g') {
      v.sodio_mg ??= n * 400 * scala;
      continue;
    }
    if (k === 'sodio_g' || k === 'sodium_g') {
      v.sodio_mg ??= n * 1000 * scala;
      continue;
    }
    if (k === 'energia_kj' || k === 'energy_kj' || k === 'kj') {
      v.energia_kcal ??= (n / 4.184) * scala;
      continue;
    }
    if (ALIAS[k]) v[ALIAS[k]] = n * scala;
  }
  if (v.energia_kcal == null) {
    const e = energiaDaMacro(v);
    if (e != null) v.energia_kcal = e;
  }
  return v;
}

export interface VoceLetta {
  /** il nome italiano generico, se `nome` è in un'altra lingua */ it?: string;
  /** valori che l'etichetta non riporta e che ha stimato chi scrive il JSON */ stimati?: Nutriente[];
  nome: string;
  /** nome inglese generico, per il confronto con la tabella */ en?: string;
  id?: string;
  grammi: number;
  min?: number;
  max?: number;
  come: ComeQuantita;
  perche?: string;
  per100: Valori;
  etichetta?: boolean;
  bevanda?: boolean;
  /** il peso non c'era: i valori sono quelli della porzione intera */ senzaPeso?: boolean;
}
export interface PastoLetto {
  margine?: { min: number; max: number };
  margini?: Margini;
  titolo: string;
  giorno: string;
  ora: string;
  momento: Momento;
  voci: VoceLetta[];
  domanda?: Domanda | null;
  testo?: string;
  /** porzioni uguali rimaste per i prossimi giorni */ avanzano?: number;
}
export type Azione =
  | { tipo: 'pasto'; pasto: PastoLetto }
  | { tipo: 'correggi'; id: string; pasto: Partial<PastoLetto> }
  | { tipo: 'elimina'; id: string }
  | { tipo: 'bere'; giorno: string; ora: string; nome: string; ml?: number; caffeina_mg?: number }
  | { tipo: 'correggi_bere'; id: string; ml?: number; caffeina_mg?: number }
  | { tipo: 'peso'; giorno: string; kg: number }
  | { tipo: 'attivita'; giorno: string; ora: string; nome: string; minuti?: number; kcal?: number; dettaglio?: string }
  | {
      tipo: 'obiettivo';
      valori: { energia_kcal?: number; proteine_g?: number; carboidrati_g?: number; grassi_g?: number };
    }
  | { tipo: 'giorno_completo'; giorno: string; completo: boolean }
  | { tipo: 'ricorda'; testo: string }
  | {
      tipo: 'comprato';
      nome: string;
      giorno: string;
      ora: string;
      grammi?: number;
      dura?: number;
      prezzo?: number;
      negozio?: string;
      scontrino?: string;
    }
  | { tipo: 'finito'; nome: string }
  | ({ tipo: 'piano' } & PianoLetto)
  | { tipo: 'margine'; min: number; max: number; perche?: string };
export interface Lettura {
  azioni: Azione[];
  risposta?: string;
  proposte: {
    titolo: string;
    perche?: string;
    margine?: { min: number; max: number };
    margini?: Margini;
    voci: VoceLetta[];
  }[];
}

const maiuscola = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const chiave = (o: O, ...nomi: string[]) => {
  const m = new Map(Object.keys(o).map(k => [norma(k), k]));
  for (const n of nomi) {
    const k = m.get(n);
    if (k && o[k] != null) return o[k];
  }
  return undefined;
};

const COME: Record<string, ComeQuantita> = {
  detta: 'detta',
  dichiarata: 'detta',
  esatta: 'detta',
  etichetta: 'etichetta',
  label: 'etichetta',
  foto: 'foto',
  abituale: 'abituale',
  solita: 'abituale',
  stimata: 'stimata',
  stima: 'stimata',
  corretta: 'corretta',
};

/** Solo per non chiedere al modello quello che si sa già: qui dentro non c'è caffeina. */
export const ACQUA = /^acqua\b|^water\b/i;
function voce(x: unknown): VoceLetta | null {
  const o = ogg(x);
  if (!o) {
    const n = str(x);
    return n ? { nome: n, grammi: 100, come: 'stimata', per100: {} } : null;
  }
  const id = str(chiave(o, 'id', 'alimento_id'));
  const nome =
    str(chiave(o, 'nome', 'name', 'alimento', 'food', 'item', 'ingrediente')) ??
    (id ? id.replaceAll('-', ' ') : undefined);
  if (!nome) return null;
  const scritta = chiave(
    o,
    'grammi',
    'grams',
    'peso_g',
    'quantita_g',
    'quantity_g',
    'weight_g',
    'g',
    'ml',
    'quantita',
    'quantity',
    'peso',
    'weight',
    'amount',
  );
  const q = numero(scritta);
  // «1,5 kg» e «33 cl»: l'unità scritta conta, ed estremi compresi.
  const u =
    typeof scritta === 'string' ? /\d\s*(kg|hg|cl|dl|mg|litr[oi]|lt|l)\b/i.exec(scritta)?.[1].toLowerCase() : '';
  const volte = !u ? 1 : /^(kg|l)/.test(u) ? 1000 : u === 'hg' || u === 'dl' ? 100 : u === 'cl' ? 10 : 0.001;
  if (q) for (const k of ['v', 'min', 'max'] as const) if (q[k] != null) q[k] = q[k]! * volte;
  const grammi = q && q.v > 0 ? q.v : 100;
  const denso = ogg(
    chiave(o, 'per_100g', 'per100g', 'per_100_g', 'per_100', 'per100', 'valori_per_100g', 'per_100_grammi'),
  );
  const annidati = ogg(
    chiave(o, 'nutrienti', 'valori', 'nutrients', 'macro', 'macros', 'nutrition', 'nutritional_values'),
  );
  let per100 = nutrienti(denso);
  if (!Object.keys(per100).length) per100 = { ...nutrienti(annidati, 100 / grammi), ...nutrienti(o, 100 / grammi) };
  const fonte = norma(str(chiave(o, 'fonte', 'source')) ?? '');
  const come = COME[norma(str(chiave(o, 'come', 'quantita_da', 'origine')) ?? '')];
  const min = numero(chiave(o, 'min', 'grammi_min'))?.v ?? q?.min;
  const max = numero(chiave(o, 'max', 'grammi_max'))?.v ?? q?.max;
  return {
    nome,
    id,
    ...(str(chiave(o, 'it', 'nome_it', 'italiano')) ? { it: str(chiave(o, 'it', 'nome_it', 'italiano')) } : {}),
    ...(str(chiave(o, 'en', 'nome_en', 'english')) ? { en: str(chiave(o, 'en', 'nome_en', 'english')) } : {}),
    grammi,
    per100,
    come: come ?? 'stimata',
    perche: str(chiave(o, 'perche', 'why', 'nota', 'note')),
    ...(min != null && max != null && min < max && min <= grammi && max >= grammi ? { min, max } : {}),
    ...(/^(true|si|1)$/.test(norma(String(chiave(o, 'bevanda', 'si_beve', 'drink', 'is_drink') ?? ''))) ||
    chiave(o, 'ml') != null ||
    ACQUA.test(inItaliano(nome))
      ? { bevanda: true }
      : {}),
    ...(q && q.v > 0 ? {} : { senzaPeso: true }),
    ...(lista(chiave(o, 'stimati')).length
      ? { stimati: lista(chiave(o, 'stimati')).flatMap(k => ALIAS[norma(String(k))] ?? []) }
      : {}),
    ...(fonte.includes('etichetta') || fonte.includes('label') ? { etichetta: true } : {}),
  };
}
const voci = (x: unknown) =>
  lista(x)
    .map(voce)
    .filter((v): v is VoceLetta => !!v);

const MOMENTO: Record<string, Momento> = {
  colazione: 'colazione',
  breakfast: 'colazione',
  pranzo: 'pranzo',
  lunch: 'pranzo',
  cena: 'cena',
  dinner: 'cena',
  spuntino: 'spuntino',
  merenda: 'spuntino',
  snack: 'spuntino',
  aperitivo: 'spuntino',
};
const ORA_TIPICA: Record<Momento, string> = { colazione: '08:30', pranzo: '13:15', cena: '20:15', spuntino: '17:00' };

/** «2026-12-24T23:30:00Z» è un istante, non l'ora che segna l'orologio qui: si porta all'ora locale. Senza fuso è già quella. */
function quiOra(s: string): string {
  if (!/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) return s;
  const t = new Date(s);
  return Number.isNaN(t.getTime()) ? s : `${giornoDi(t)}T${oraDi(t)}`;
}
function quando(o: O, adesso: Date): { giorno: string; ora: string; momento: Momento } {
  const q = quiOra(str(chiave(o, 'quando', 'datetime', 'data_ora', 'timestamp')) ?? '');
  const d = quiOra(str(chiave(o, 'giorno', 'data', 'date')) ?? '');
  const h = str(chiave(o, 'ora', 'time', 'orario')) ?? '';
  const oggi = giornoDi(adesso);
  let giorno = /(\d{4}-\d{2}-\d{2})/.exec(d)?.[1] ?? /(\d{4}-\d{2}-\d{2})/.exec(q)?.[1];
  // Sugli scontrini la data è 24/12/26, 24-12-2026 o 24.12.26.
  const it = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(d || q);
  if (!giorno && it && Number(it[2]) <= 12 && Number(it[1]) <= 31)
    giorno = `${it[3].padStart(4, '20')}-${it[2].padStart(2, '0')}-${it[1].padStart(2, '0')}`;
  if (giorno && !giornoVero(giorno)) giorno = undefined;
  const detto = !!giorno || /\bieri\b|\boggi\b|yesterday|today/i.test(d || q);
  if (!giorno) giorno = /\bieri\b|yesterday/i.test(d || q) ? spostaGiorno(oggi, -1) : oggi;
  // Una data nel futuro è quasi sempre un errore del modello.
  if (giorno > oggi) giorno = oggi;
  const mom = MOMENTO[norma(str(chiave(o, 'momento', 'slot', 'pasto', 'meal', 'meal_type', 'tipo_pasto')) ?? '')];
  const om = /\b(\d{1,2})[:.](\d{2})\b/.exec(h) ?? /T(\d{2}):(\d{2})/.exec(q) ?? /\b(\d{1,2}):(\d{2})\b/.exec(q);
  let ora = om && Number(om[1]) < 24 && Number(om[2]) < 60 ? `${om[1].padStart(2, '0')}:${om[2]}` : undefined;
  if (!ora)
    ora =
      mom && (giorno !== oggi || momentoDa(oraDi(adesso)) !== mom)
        ? ORA_TIPICA[mom]
        : giorno === oggi
          ? oraDi(adesso)
          : '12:30';
  // Una cena registrata dopo mezzanotte, o al mattino, è quella di ieri: un pasto non sta mai nel futuro.
  if (!detto && giorno === oggi && ora > oraDi(adesso)) giorno = spostaGiorno(oggi, -1);
  return { giorno, ora, momento: mom ?? momentoDa(ora) };
}

function domanda(x: unknown): Domanda | null {
  const o = ogg(x);
  const testo = o ? str(chiave(o, 'testo', 'domanda', 'text')) : str(x);
  if (!testo) return null;
  return {
    testo,
    opzioni: o
      ? lista(chiave(o, 'opzioni', 'options'))
          .map(str)
          .filter((s): s is string => !!s)
          .slice(0, 4)
      : [],
  };
}

/** «kcal_min» e «kcal_max» del pasto intero, oppure «620-860» in un campo solo. */
function margineDi(o: O): { margine?: { min: number; max: number }; margini?: Margini } {
  const u = ogg(chiave(o, 'margine_kcal', 'margine', 'margin', 'range_kcal', 'kcal_range'));
  const solo = numero(chiave(o, 'margine_kcal', 'kcal_range', 'range_kcal'));
  const min = numero(u ? chiave(u, 'min') : chiave(o, 'kcal_min', 'energia_min', 'calories_min'))?.v ?? solo?.min;
  const max = numero(u ? chiave(u, 'max') : chiave(o, 'kcal_max', 'energia_max', 'calories_max'))?.v ?? solo?.max;
  const margini: Margini = {};
  for (const [k, x] of Object.entries(ogg(chiave(o, 'margini', 'margins', 'ranges')) ?? {})) {
    const n = ALIAS[norma(k)],
      due = ogg(x);
    if (!n || n === 'energia_kcal') continue;
    // [18, 27], {"min":18,"max":27} oppure «18-27».
    const [a, b] = Array.isArray(x)
      ? [numero(x[0])?.v, numero(x.at(-1))?.v]
      : due
        ? [numero(chiave(due, 'min'))?.v, numero(chiave(due, 'max'))?.v]
        : [numero(x)?.min, numero(x)?.max];
    if (a != null && b != null && a <= b && b > 0) margini[n] = [a, b];
  }
  return {
    ...(min != null && max != null && min <= max && max > 0 && max < 20_000
      ? { margine: { min: Math.round(min), max: Math.round(max) } }
      : {}),
    ...(Object.keys(margini).length ? { margini } : {}),
  };
}

function pasto(o: O, adesso: Date): PastoLetto | null {
  let vs = voci(chiave(o, 'alimenti', 'voci', 'ingredienti', 'foods', 'items', 'ingredients', 'cibi'));
  const titolo = str(chiave(o, 'titolo', 'title', 'nome', 'name', 'descrizione', 'description', 'piatto'));
  if (!vs.length) {
    const tot = ogg(chiave(o, 'totali', 'totale', 'totals', 'total', 'nutrienti', 'macros')) ?? o;
    if (!Object.keys(nutrienti(tot)).length || !titolo) return null;
    const v = voce({ ...tot, nome: titolo, grammi: chiave(o, 'grammi', 'grams', 'peso_g') ?? 100 });
    if (!v) return null;
    vs = [v];
  }
  return {
    titolo: titolo && titolo.length <= 70 ? titolo : titoloDa(vs),
    ...quando(o, adesso),
    voci: vs,
    domanda: domanda(chiave(o, 'domanda', 'question')),
    testo: str(chiave(o, 'testo', 'descrizione')),
    ...margineDi(o),
    ...(n => (n ? { avanzano: Math.min(12, Math.max(1, Math.round(n))) } : {}))(
      numero(chiave(o, 'avanzano', 'porzioni_avanzate', 'leftovers'))?.v,
    ),
  };
}
export const titoloDa = (vs: { nome: string }[]) => {
  const n = vs
    .slice(0, 3)
    .map(v => v.nome.split(',')[0].toLowerCase())
    .join(', ');
  return n.charAt(0).toUpperCase() + n.slice(1);
};

/** Dove sta la roba comprata, comunque l'abbia scritta l'altra app: «comprato», uno scontrino con i suoi articoli, o un elenco con i prezzi. */
function roba(r: O, spesa: boolean): { cose: unknown; testa: O } | null {
  const s = chiave(r, 'scontrino', 'ricevuta', 'receipt');
  const so = ogg(s);
  const testa = so ? { ...r, ...so } : r;
  const dentro = so
    ? chiave(so, 'cose', 'comprato', 'articoli', 'prodotti', 'items', 'righe', 'products', 'line_items')
    : Array.isArray(s)
      ? s
      : undefined;
  const detta = chiave(r, 'comprato', 'spesa', 'acquisti');
  const d = ogg(detta);
  if (d) {
    const c = chiave(d, 'cose', 'articoli', 'prodotti', 'items');
    return c === undefined ? { cose: detta, testa } : { cose: c, testa: { ...testa, ...d } };
  }
  if (Array.isArray(detta) || typeof detta === 'string') return { cose: detta, testa };
  if (dentro !== undefined) return { cose: dentro, testa };
  const l = chiave(r, 'articoli', 'prodotti', 'cose', 'items', 'products', 'line_items', 'righe', 'alimenti');
  if (!Array.isArray(l) || !l.length) return null;
  const os = l.map(ogg);
  const cibo = os.some(
    o => o && (chiave(o, 'per_100g', 'alimenti', 'foods') != null || Object.keys(nutrienti(o)).length),
  );
  return !cibo && (spesa || os.some(o => o && chiave(o, ...PREZZO) != null)) ? { cose: l, testa } : null;
}
/** Su uno scontrino ci sono anche sacchetti, detersivi e sconti: non si mangiano. */
const NON_CIBO =
  /\b(?:sacchett|shopper|bust[ae] (?:spesa|bio|compost)|borsa\b|detersiv|ammorbid|sapon|shampoo|bagnoschium|dentifric|carta (?:igien|forno|casa|cucina)|tovagliol|scottex|fazzolett|spugn|pannol|deodorant|candeggin|rasoi|alluminio|pellicola|cauzion|scont[oi]\b|coupon|sub ?total|total[ei]?\b|contant[ei]|resto\b|iva\b|bancomat|arrotondament)/i;
/** «0,412 kg», «4x125 g», «1.5 L» → grammi (o ml). Un numero da solo è già in grammi. */
export function pesoDi(x: unknown): number | undefined {
  if (typeof x === 'number') return x > 0 && Number.isFinite(x) ? x : undefined;
  const t = str(x);
  if (!t) return undefined;
  const m = /(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|hg|grammi|gr|g|cl|ml|litr[oi]|lt|l)\b/i.exec(t);
  if (!m) return numero(t)?.v || undefined;
  const u = m[3].toLowerCase();
  return (
    Math.round(
      Number(m[1] ?? 1) *
        Number(m[2].replace(',', '.')) *
        (/^(kg|l)/.test(u) ? 1000 : u === 'hg' ? 100 : u === 'cl' ? 10 : 1),
    ) || undefined
  );
}
const PREZZO = ['prezzo', 'prezzo_totale', 'importo', 'costo', 'euro', 'price', 'total_price', 'amount_paid'] as const;

/** `spesa`: si sa già che è una spesa, quindi un elenco di cibi senza altro è roba comprata e non un pasto. */
export function leggi(x: unknown, adesso = new Date(), spesa = false): Lettura {
  const out: Lettura = { azioni: [], proposte: [] };
  const radice = Array.isArray(x) ? (roba({ cose: x }, spesa) ? { comprato: x } : { pasti: x }) : ogg(x);
  if (!radice) throw new ErroreJson('Il JSON non contiene pasti.');
  const bevi = (y: unknown, q: { giorno: string; ora: string }) => {
    const n =
      typeof y === 'number'
        ? { nome: 'Acqua', ml: y }
        : typeof y === 'string'
          ? numero(y) && !/[a-z]{3,}/i.test(y.replace(/ml|cl|litr[io]/gi, ''))
            ? { nome: 'Acqua', ml: y }
            : { nome: y }
          : ogg(y);
    if (!n) return;
    const o = n as O;
    const t = str(chiave(o, 'quantita', 'ml', 'grammi', 'volume', 'volume_ml', 'amount', 'quantity')) ?? '';
    let ml = numero(t)?.v;
    if (ml && /(?:\b|\d)cl\b/i.test(t)) ml *= 10;
    else if (ml && ml < 10 && /(?:\b|\d)l\b|litr/i.test(t)) ml *= 1000;
    const l = numero(chiave(o, 'litri', 'l'))?.v;
    if (!ml && l) ml = l * 1000;
    const nome = str(chiave(o, 'nome', 'name', 'cosa', 'bevanda', 'drink')) ?? 'Acqua';
    const c = numero(chiave(o, 'caffeina_mg', 'caffeina', 'caffeine_mg', 'caffeine'))?.v;
    const suo = chiave(o, 'giorno', 'data', 'date', 'ora', 'time', 'quando') != null ? quando(o, adesso) : q;
    if (ACQUA.test(inItaliano(nome)) && !ml) return;
    const volte = Math.min(
      20,
      Math.max(1, Math.round(numero(chiave(o, 'volte', 'numero', 'count', 'tazze', 'bicchieri'))?.v ?? 1)),
    );
    for (let i = 0; i < volte; i++)
      out.azioni.push({
        tipo: 'bere',
        giorno: suo.giorno,
        ora: suo.ora,
        nome: maiuscola(nome),
        ml,
        ...(c != null ? { caffeina_mg: c } : {}),
      });
  };
  // La spesa: basta il nome. Quanto pesa e quanto dura si suppone, se non è scritto.
  const compro = (y: unknown, o0: O) => {
    const q = quando(o0, adesso);
    const negozio = str(chiave(o0, 'negozio', 'supermercato', 'store', 'merchant'))?.slice(0, 40);
    const stampata =
      (chiave(o0, 'giorno', 'data', 'date') != null && chiave(o0, 'ora', 'time', 'orario') != null) ||
      /\d[T ]\d{1,2}:\d{2}/.test(str(chiave(o0, 'quando', 'data_ora', 'datetime', 'timestamp', 'data', 'date')) ?? '');
    const comune = {
      giorno: q.giorno,
      ora: q.ora,
      ...(negozio ? { negozio } : {}),
      ...(stampata ? { scontrino: `${q.giorno} ${q.ora}` } : {}),
    };
    for (const x of lista(y)) {
      const o = ogg(x);
      if (!o) {
        const t = str(x);
        if (t)
          for (const z of leggiSpesa(t))
            if (!NON_CIBO.test(z.nome)) out.azioni.push({ tipo: 'comprato', ...z, ...comune });
        continue;
      }
      const nome = str(
        chiave(o, 'nome', 'name', 'cosa', 'prodotto', 'articolo', 'descrizione', 'description', 'item', 'product'),
      );
      const costa = chiave(o, ...PREZZO);
      if (
        !nome ||
        nome.length > 80 ||
        NON_CIBO.test(nome) ||
        /^\s*[-−]/.test(String(costa ?? '')) ||
        (typeof costa === 'number' && costa < 0)
      )
        continue;
      const quanti = chiave(o, 'quantita', 'quantity', 'qty', 'pezzi', 'numero');
      const soloPezzi = quanti != null && !/[a-z]/i.test(String(quanti)) && (numero(quanti)?.v ?? 99) <= 30;
      const kg = numero(chiave(o, 'kg', 'peso_kg'))?.v;
      const g =
        pesoDi(chiave(o, 'grammi', 'ml', 'grams', 'quantita_g', 'peso_g', 'peso', 'weight')) ??
        (kg ? kg * 1000 : undefined) ??
        (soloPezzi
          ? numero(quanti)!.v > 1
            ? leggiSpesa(`${Math.round(numero(quanti)!.v)} ${nome.split(',')[0]}`)[0]?.grammi
            : undefined
          : pesoDi(quanti)) ??
        (/\d\s*(?:kg|gr?|ml|cl|lt?)\b/i.test(nome) ? pesoDi(nome) : undefined);
      const dura = numero(chiave(o, 'dura_giorni', 'dura', 'giorni'))?.v,
        prezzo = numero(costa)?.v;
      const pulito =
        nome.replace(/\s*(?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|gr?|ml|cl|lt?)\b\.?/i, '').trim() || nome;
      out.azioni.push({
        tipo: 'comprato',
        nome: maiuscola(pulito === pulito.toUpperCase() ? pulito.toLowerCase() : pulito),
        ...comune,
        ...(g ? { grammi: g } : {}),
        ...(dura ? { dura } : {}),
        ...(prezzo && prezzo < 500 ? { prezzo } : {}),
      });
    }
  };
  const metti = (y: unknown) => {
    const o = ogg(y);
    if (!o) return;
    const tipo = norma(str(chiave(o, 'tipo', 'azione', 'type')) ?? 'pasto');
    const id = str(chiave(o, 'pasto_id', 'id')) ?? (tipo !== 'pasto' ? str(o.pasto) : undefined);
    if (tipo === 'elimina' && id) {
      out.azioni.push({ tipo: 'elimina', id });
      return;
    }
    if (tipo === 'correggi' && id) {
      const p = pasto(o, adesso);
      const base: Partial<PastoLetto> = {};
      if (p?.voci.length) {
        base.voci = p.voci;
        base.domanda = p.domanda;
        base.margine = p.margine;
        base.margini = p.margini;
      }
      const av = numero(chiave(o, 'avanzano'))?.v;
      if (av != null) base.avanzano = Math.min(12, Math.round(av));
      const tit = str(chiave(o, 'titolo'));
      if (tit) base.titolo = tit;
      if (chiave(o, 'quando', 'giorno', 'data', 'ora', 'momento') != null) Object.assign(base, quando(o, adesso));
      out.azioni.push({ tipo: 'correggi', id, pasto: base });
      return;
    }
    if (tipo === 'peso') {
      const kg = numero(chiave(o, 'kg', 'peso_kg', 'valore'))?.v;
      if (kg && kg > 20 && kg < 300) out.azioni.push({ tipo: 'peso', giorno: quando(o, adesso).giorno, kg });
      return;
    }
    if (tipo === 'correggi_bere' && id) {
      out.azioni.push({
        tipo: 'correggi_bere',
        id,
        ml: numero(chiave(o, 'ml'))?.v || undefined,
        caffeina_mg: numero(chiave(o, 'caffeina_mg', 'caffeina'))?.v,
      });
      return;
    }
    if (tipo === 'bere' || tipo === 'acqua') {
      bevi(o, quando(o, adesso));
      return;
    }
    if (tipo === 'attivita') {
      const nome = str(chiave(o, 'nome', 'titolo'));
      if (!nome) return;
      const { giorno, ora } = quando(o, adesso);
      out.azioni.push({
        tipo: 'attivita',
        giorno,
        ora,
        nome,
        minuti: numero(chiave(o, 'minuti', 'durata_min'))?.v,
        kcal: numero(chiave(o, 'kcal', 'energia_kcal'))?.v,
        dettaglio: str(chiave(o, 'dettaglio', 'nota')),
      });
      return;
    }
    if (tipo === 'obiettivo' || tipo === 'obiettivi') {
      const n = nutrienti(o);
      const v: Record<string, number> = {};
      for (const k of ['proteine_g', 'carboidrati_g', 'grassi_g'] as const) if (n[k]) v[k] = n[k]!;
      const e = numero(chiave(o, 'energia_kcal', 'kcal', 'energia', 'calorie', 'calories', 'energy'))?.v;
      if (e) v.energia_kcal = e;
      if (Object.keys(v).length) out.azioni.push({ tipo: 'obiettivo', valori: v });
      return;
    }
    if (tipo === 'giorno_completo') {
      out.azioni.push({
        tipo: 'giorno_completo',
        giorno: quando(o, adesso).giorno,
        completo: chiave(o, 'completo') !== false,
      });
      return;
    }
    if (tipo === 'ricorda') {
      const t = str(chiave(o, 'testo', 'ricordo'));
      if (t) out.azioni.push({ tipo: 'ricorda', testo: t });
      return;
    }
    if (tipo === 'comprato' || tipo === 'spesa') {
      compro(chiave(o, 'cose', 'alimenti', 'voci', 'items', 'prodotti', 'articoli') ?? o, o);
      return;
    }
    if (tipo === 'margine') {
      const min = numero(chiave(o, 'min'))?.v,
        max = numero(chiave(o, 'max'))?.v;
      if (min && max && min <= max) out.azioni.push({ tipo: 'margine', min, max, perche: str(chiave(o, 'perche')) });
      return;
    }
    if (tipo === 'finito') {
      for (const x of lista(chiave(o, 'nomi', 'cose', 'nome'))) {
        const n = str(ogg(x) ? chiave(ogg(x)!, 'nome') : x);
        if (n) out.azioni.push({ tipo: 'finito', nome: n });
      }
      return;
    }
    const p = pasto(o, adesso);
    const q = quando(o, adesso);
    for (const b of lista(chiave(o, 'bere', 'bevande', 'drinks'))) bevi(b, q);
    if (!p) return;
    // Acqua, caffè amaro e simili dentro un pasto: contano come bevute, non come cibo.
    const resta = p.voci.filter(v => {
      const e = v.per100.energia_kcal;
      const solo =
        v.bevanda && !v.id && (ACQUA.test(inItaliano(v.nome)) || (e != null && e < 6)) && !(v.per100.alcol_g ?? 0);
      if (solo)
        bevi(
          {
            nome: v.nome,
            ml: v.senzaPeso ? undefined : v.grammi,
            caffeina_mg: v.per100.caffeina_mg == null ? undefined : (v.per100.caffeina_mg * v.grammi) / 100,
          },
          q,
        );
      return !solo;
    });
    if (resta.length) out.azioni.push({ tipo: 'pasto', pasto: { ...p, voci: resta } });
  };
  // La risposta alla domanda sulla spesa: non è ancora comprato niente, è da comprare.
  const piano = chiave(radice, 'piano', 'plan');
  if (piano !== undefined) {
    const daComprare = lista(chiave(radice, 'lista', 'spesa', 'shopping', 'list')).flatMap(x => {
      const o = ogg(x);
      if (!o) return leggiSpesa(str(x) ?? '');
      const nome = str(chiave(o, 'nome', 'name', 'cosa', 'prodotto', 'item'));
      const grammi = pesoDi(chiave(o, 'grammi', 'ml', 'grams', 'quantita', 'peso', 'quantity'));
      const per = str(chiave(o, 'per', 'for', 'perche'));
      return nome
        ? [
            {
              nome: maiuscola(nome.slice(0, 60)),
              ...(grammi ? { grammi: Math.round(grammi) } : {}),
              ...(per ? { per } : {}),
            },
          ]
        : [];
    });
    const giorni = lista(piano).flatMap((x, i) => {
      const o = ogg(x);
      const pasti = (o ? lista(chiave(o, 'pasti', 'meals', 'piatti')) : [x]).flatMap(y => {
        const z = ogg(y);
        const t = z
          ? [str(chiave(z, 'momento', 'quando')), str(chiave(z, 'titolo', 'piatto', 'nome'))].filter(Boolean).join(': ')
          : str(y);
        return t ? [t] : [];
      });
      return pasti.length
        ? [{ nome: maiuscola(str(o && chiave(o, 'giorno', 'day', 'nome')) ?? String(i + 1)), pasti }]
        : [];
    });
    if (!daComprare.length && !giorni.length)
      throw new ErroreJson('Ho letto il JSON, ma dentro non c’è niente da salvare.');
    const nota = str(chiave(radice, 'nota', 'note'));
    out.azioni.push({ tipo: 'piano', giorni, lista: daComprare, ...(nota ? { nota } : {}) });
    return out;
  }
  const azioni = chiave(radice, 'azioni', 'actions');
  const pasti = chiave(radice, 'pasti', 'meals', 'diario');
  if (azioni !== undefined) lista(azioni).forEach(metti);
  if (pasti !== undefined)
    for (const p of lista(pasti)) {
      const o = ogg(p);
      if (o)
        metti({
          ...o,
          tipo: 'pasto',
          data: chiave(o, 'data', 'giorno', 'date', 'quando') ?? chiave(radice, 'data', 'giorno', 'date'),
        });
    }
  // Tutto il resto può stare accanto ai pasti, o da solo: basta che ci sia qualcosa da salvare.
  const cons = ogg(chiave(radice, 'consumo'));
  if (cons) metti({ ...cons, tipo: 'margine' });
  const q0 = quando(radice, adesso);
  const bere =
    pasti === undefined && chiave(radice, 'alimenti', 'foods') !== undefined
      ? undefined
      : chiave(radice, 'bere', 'bevande', 'drinks', 'beverages');
  const acqua = chiave(radice, 'acqua_ml', 'acqua', 'water_ml', 'water');
  const att = chiave(radice, 'attivita', 'allenamenti', 'activities');
  const kg = chiave(radice, 'peso_kg', 'weight_kg');
  const presa = roba(radice, spesa);
  if (presa) compro(presa.cose, presa.testa);
  if (bere !== undefined) for (const b of lista(bere)) bevi(b, q0);
  if (acqua !== undefined)
    for (const b of lista(acqua))
      bevi(ogg(b) ? { nome: 'Acqua', ...ogg(b) } : typeof b === 'number' ? b : { nome: 'Acqua', ml: b }, q0);
  if (att !== undefined && typeof att === 'object')
    for (const x of lista(att)) metti({ ...(ogg(x) ?? {}), tipo: 'attivita' });
  if (kg !== undefined) metti({ tipo: 'peso', kg, giorno: q0.giorno });
  const fine = chiave(radice, 'giorno_completo', 'completo');
  if (typeof fine === 'boolean') metti({ tipo: 'giorno_completo', completo: fine, giorno: q0.giorno });
  if (
    [
      azioni,
      pasti,
      bere,
      acqua,
      att,
      kg,
      presa ?? undefined,
      cons ?? undefined,
      typeof fine === 'boolean' ? fine : undefined,
    ].every(x => x === undefined)
  )
    metti(radice);
  out.risposta = str(chiave(radice, 'risposta', 'answer'));
  out.proposte = lista(chiave(radice, 'proposte'))
    .map(p => {
      const o = ogg(p);
      const vs = o ? voci(chiave(o, 'alimenti', 'voci')) : [];
      return o && vs.length
        ? {
            titolo: str(chiave(o, 'titolo', 'nome')) ?? titoloDa(vs),
            perche: str(chiave(o, 'perche', 'nota')),
            voci: vs,
            ...margineDi(o),
          }
        : null;
    })
    .filter(p => !!p);
  if (!out.azioni.length && !out.risposta && !out.proposte.length)
    throw new ErroreJson('Ho letto il JSON, ma dentro non c’è niente da salvare.');
  return out;
}

/** true se un testo scritto o incollato nella casella è in realtà un JSON di pasti. */
export function sembraJson(t: string) {
  return (
    /[{[]/.test(t) &&
    /["“'](?:alimenti|pasti|foods|items|meals|ingredienti|piano|lista|grammi|calories|energia_kcal|per_100g|ciba|bere|comprato|scontrino|articoli|spesa|prezzo|price|acqua_ml|consumo|caffeina_mg)["”']\s*:/i.test(
      t,
    )
  );
}
export { MOMENTI };
