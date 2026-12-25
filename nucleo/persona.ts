// Quello che dipende da chi sei: riferimenti, fabbisogno di partenza, allergie.
import type { Nutriente, Profilo } from './tipi.ts';
import { NUTRIENTI } from './tipi.ts';

export const etaDi = (p: Profilo, oggi = new Date()) =>
  p.anno_nascita ? oggi.getFullYear() - p.anno_nascita : undefined;
/** Assunzione raccomandata per la popolazione (LARN, adulti). Senza sesso ed età valgono i valori generali della tabella. */
const DONNA: Partial<Record<Nutriente, number>> = { ferro_mg: 18, zinco_mg: 9, vitamina_c_mg: 85, vitamina_a_ug: 600 };
export function rifDi(k: Nutriente, p: Profilo): number | null {
  const base = NUTRIENTI.find(n => n.k === k)!.rif;
  if (base == null) return null;
  const eta = etaDi(p) ?? 30;
  if (k === 'ferro_mg' && p.sesso === 'f') return eta >= 50 ? 10 : 18;
  if (k === 'calcio_mg' && eta >= 60) return 1200;
  if (k === 'vitamina_d_ug' && eta >= 75) return 20;
  return p.sesso === 'f' ? (DONNA[k] ?? base) : base;
}

// ---- fabbisogno di partenza ----
export const ATTIVITA = [
  { k: 1.4, nome: 'Poco', dice: 'quasi sempre seduto' },
  { k: 1.55, nome: 'Normale', dice: 'cammini ogni giorno' },
  { k: 1.7, nome: 'Tanto', dice: 'in piedi, o ti alleni spesso' },
  { k: 1.9, nome: 'Tantissimo', dice: 'lavoro fisico o sport ogni giorno' },
] as const;
/** Mifflin-St Jeor per l'attività. È una stima: per una persona sola sbaglia facilmente del 10%, e poi la correggono i dati. */
export function consumoFormula(p: Profilo, kg?: number, oggi = new Date()): number | null {
  const eta = etaDi(p, oggi);
  if (!kg || !p.altezza_cm || !eta || !p.sesso || eta < 18) return null;
  return (10 * kg + 6.25 * p.altezza_cm - 5 * eta + (p.sesso === 'm' ? 5 : -161)) * (p.attivita ?? 1.55);
}
/** Le proteine: 0,9 g per chilo bastano a un adulto (LARN); di più ha senso se il peso deve cambiare. */
export function partenza(
  p: Profilo,
  kg?: number,
  oggi = new Date(),
): { energia_kcal: number; proteine_g: number } | null {
  const c = consumoFormula(p, kg, oggi);
  if (!c) return null;
  const riposo = c / (p.attivita ?? 1.55);
  const ritmo = p.ritmo_kg ?? 0;
  // Chi vuole scendere non parte mai sotto quello che il corpo consuma da fermo.
  return {
    energia_kcal: Math.round(Math.max(riposo, c + (ritmo * 7700) / 7) / 50) * 50,
    proteine_g: Math.round((kg! * (ritmo ? 1.6 : 1.1)) / 5) * 5,
  };
}

// ---- allergie ----
export const ALLERGENI: { k: string; nome: string; r: RegExp; off: string }[] = [
  {
    k: 'glutine',
    nome: 'Glutine',
    off: 'gluten',
    r: /\bpan[ei]\b|\bpasta\b|spaghett|penne|lasagn|pizz|focacc|cracker|grissin|biscott|\btort[ae]|cornett|brioche|farro|\borzo|segale|couscous|cous cous|seitan|pangratt|impanat|crocchett|cotolett|piadin|tortellin|ravioli|gnocch|\bbirra|semolin|bulgur|panettone|pandoro/,
  },
  {
    k: 'latte',
    nome: 'Latte',
    off: 'milk',
    r: /\blatte\b(?!.{0,12}(?:soia|mandorl|avena|riso|cocco))|yogurt(?!.{0,12}soia)|formagg|mozzarell|parmigian|\bgrana\b|scamorz|cacioca|ricott|stracchin|pecorin|skyr|kefir|\bfeta\b|provol|gorgonz|burro(?! d.{1,2}arachid)|panna|besciamell|\bgelat[oi]\b|cappuccin|pizz|lasagn|tiramis|burrat/,
  },
  {
    k: 'uova',
    nome: 'Uova',
    off: 'eggs',
    r: /\buov|frittat|omelette|maiones|carbonara|tiramis|meringh|pasta all.uovo|tagliatell/,
  },
  { k: 'arachidi', nome: 'Arachidi', off: 'peanuts', r: /arachid/ },
  {
    k: 'guscio',
    nome: 'Frutta a guscio',
    off: 'nuts',
    r: /\bnoc[ie]\b(?! mosc)|mandorl|nocciol(?!at)|pistacch|anacard|pinoli|pesto|nutella|macadamia|pecan|gianduia/,
  },
  {
    k: 'pesce',
    nome: 'Pesce',
    off: 'fish',
    r: /tonn[oi]\b|salmon|merluzz|sgombr|sardin|\balic[ei]|acciug|\bpesce\b|trot[ae]\b|orat[ae]|branzin|platess|surimi|baccal|bastoncin|sushi/,
  },
  { k: 'crostacei', nome: 'Crostacei', off: 'crustaceans', r: /gamber|scamp|aragost|granchi|astic|mazzancoll|paella/ },
  {
    k: 'molluschi',
    nome: 'Molluschi',
    off: 'molluscs',
    r: /cozz|vongol|calamar|polp[oi]\b|seppi|ostric|totan|capesant|paella/,
  },
  { k: 'soia', nome: 'Soia', off: 'soybeans', r: /soia|tofu|edamame|tempeh|\bmiso\b/ },
  { k: 'sesamo', nome: 'Sesamo', off: 'sesame-seeds', r: /sesamo|tahin|hummus/ },
];
/** Quali delle sue allergie c'entrano con questo cibo. Guarda il nome e, se c'è, l'etichetta. Un piatto che non le nomina non è per questo sicuro. */
export function allergieIn(p: Profilo, nome: string, etichetta: string[] = []): string[] {
  const n = nome.toLowerCase();
  return ALLERGENI.filter(x => p.allergie?.includes(x.k) && (x.r.test(n) || etichetta.includes(x.k)))
    .filter(x => !new RegExp(`senza ${x.k === 'latte' ? '(?:latte|lattosio)' : x.k}`).test(n))
    .map(x => x.nome.toLowerCase());
}
