// Quello che dipende da chi sei: riferimenti, fabbisogno di partenza, allergie.
import type { Nutriente, Profilo } from './tipi.ts';
import { inItaliano, LINGUA } from './lingua.ts';
import { NUTRIENTI, RIF_ACQUA } from './tipi.ts';

/** Da bere: la parte che non arriva dal cibo, secondo EFSA. 2 litri per un uomo, 1,6 per una donna. */
export const rifAcqua = (p: Profilo) => (p.sesso === 'f' ? 1600 : RIF_ACQUA);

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
/** La percentuale di grasso, solo se torna col peso e l'altezza: nessun corpo ha più di 28 kg di massa magra per metro quadro, o meno di 11. */
export function grassoBuono(p: Profilo, kg?: number): number | undefined {
  const g = p.grasso_pct;
  if (g == null || !kg || !p.altezza_cm || g < (p.sesso === 'm' ? 3 : 8) || g > 65) return;
  const magra = (kg * (1 - g / 100)) / (p.altezza_cm / 100) ** 2;
  return magra >= 11 && magra <= 28 ? g : undefined;
}
/** Quanto si spende da fermi. Con la percentuale di grasso si parte dalla massa magra (Katch-McArdle), altrimenti Mifflin-St Jeor. */
export function riposoFormula(p: Profilo, kg?: number, oggi = new Date()): number | null {
  const eta = etaDi(p, oggi);
  if (!kg || !p.altezza_cm || !eta || !p.sesso || eta < 18 || p.gravidanza) return null;
  const g = grassoBuono(p, kg);
  if (g != null) return 370 + 21.6 * kg * (1 - g / 100);
  return 10 * kg + 6.25 * p.altezza_cm - 5 * eta + (p.sesso === 'm' ? 5 : -161);
}
/** Il consumo di un giorno. È una stima: per una persona sola sbaglia facilmente del 10%, e poi la correggono i dati. */
export function consumoFormula(p: Profilo, kg?: number, oggi = new Date()): number | null {
  const r = riposoFormula(p, kg, oggi);
  return r && r * (p.attivita ?? 1.55);
}

// ---- quando un numero può fare male, o è scritto male ----
export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;
/** Solo adulti, fuori dalla gravidanza. OMS: sotto 18,5 è sottopeso, sotto 16 magrezza grave. */
export function magrezza(p: Profilo, kg?: number, oggi = new Date()): 'grave' | 'sotto' | null {
  if (!kg || !p.altezza_cm || p.gravidanza || (etaDi(p, oggi) ?? 30) < 18) return null;
  const b = bmi(kg, p.altezza_cm);
  return b < 16 ? 'grave' : b < 18.5 ? 'sotto' : null;
}
/**
 * Quando non si danno numeri, e perché. Con una magrezza grave nemmeno per salire: ricominciare a mangiare va seguito da un medico,
 * perché farlo in fretta è pericoloso (sindrome da rialimentazione).
 */
export function senzaPiano(
  p: Profilo,
  oggi = new Date(),
  kg?: number,
): 'minore' | 'gravidanza' | 'grave' | 'delicato' | null {
  const eta = etaDi(p, oggi);
  if (eta != null && eta < 18) return 'minore';
  if (p.gravidanza) return 'gravidanza';
  return magrezza(p, kg, oggi) === 'grave' ? 'grave' : p.delicato ? 'delicato' : null;
}
/** A chi non si propone di scendere di peso, qualunque cosa ci sia scritta nel profilo. */
export const nonScende = (p: Profilo, kg?: number, oggi = new Date()) =>
  !!senzaPiano(p, oggi, kg) || !!magrezza(p, kg, oggi);
export const ritmoSano = (p: Profilo, kg?: number, oggi = new Date()) => {
  const r = p.ritmo_kg ?? 0;
  return r < 0 && nonScende(p, kg, oggi) ? 0 : r;
};
/** L'energia scritta nel profilo. A chi non si danno numeri resta solo quella messa a mano, per esempio dal medico. */
export const energiaScelta = (p: Profilo, kg?: number, oggi = new Date()) =>
  !p.obiettivo_fisso && ['grave', 'delicato'].includes(senzaPiano(p, oggi, kg) ?? '') ? undefined : p.energia_kcal;
/**
 * Un corpo possibile ma raro: di solito è un errore di battitura, a volte è una persona che sta male. Non si decide da soli: si chiede.
 * Per i minorenni il BMI degli adulti non vale, e si chiede solo ai valori estremi a ogni età.
 */
export function daRicontrollare(p: Profilo, kg?: number, oggi = new Date()): 'altezza' | 'basso' | 'alto' | null {
  const cm = p.altezza_cm,
    adulto = (etaDi(p, oggi) ?? 30) >= 18;
  if (cm && adulto && (cm < 135 || cm > 215)) return 'altezza';
  if (!cm || !kg) return null;
  const b = bmi(kg, cm);
  return b < (adulto ? 16 : 13) ? 'basso' : b > (adulto ? 60 : 45) ? 'alto' : null;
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
/** Le stesse cose in inglese, spagnolo, tedesco e francese: se manca il nome italiano, l'avviso non può saltare. Nel dubbio avvisa. */
const SENZA: Record<string, RegExp> = {
  glutine: /gluten.?free|sin gluten|glutenfrei|sans gluten/,
  latte:
    /dairy.?free|(?:oat|soy|almond|rice|coconut) milk|(?:hafer|soja|mandel|reis|kokos)(?:milch|drink)|(?:leche|bebida|lait|boisson) d['’e]+ ?(?:avena|soja|almendra|arroz|coco|avoine|amande|riz)/,
};
export const ALTROVE: Record<string, RegExp> = {
  glutine:
    /wheat|bread|\btoast|noodle|flour|\bpie\b|cake|cookie|biscuit|cracker|barley|\brye\b|spelt|couscous|bagel|croissant|muffin|pancake|waffle|\bbeer\b|pizza|pasta|spaghetti|lasagn|trigo|\bpan\b|harina|galleta|tostada|cebada|cerveza|empanad|bizcocho|weizen|brot|brötchen|nudel|mehl|kuchen|keks|gerste|roggen|dinkel|\bbier\b|brezel|\bblé\b|\bpain\b|pâtes|farine|gâteau|\borge\b|seigle|épeautre|bière|crêpe|baguette|brioche|seitan/,
  latte:
    /\bmilk(?! chocolate substitute)|cheese|yogh?urt|(?<!nut |nuss|almond )butter(?! ?(?:nut|bean))|cream|whey|\bleche\b|queso|yogur|mantequilla|\bnata\b|helado|milch|käse|joghurt|sahne|quark|\brahm|molke|\blait\b|fromage|yaourt|beurre(?! de cacahu)|crème|glace|mozzarella|parmesan|cheddar|\bfeta\b|kefir|skyr|latte|pizza|lasagn/,
  uova: /\begg|omelet|mayo|\bhuevo|tortilla de patata|mayonesa|\bei(?:er)?\b|spiegelei|rührei|(?<!b)(?:œ|oe)uf|meringue/,
  arachidi: /peanut|groundnut|cacahuet|cacahuète|maní\b|erdnuss|erdnüsse|satay/,
  guscio:
    /\bnuts?\b|walnut|almond|hazelnut|cashew|pistach|pecan|macadamia|nutella|pesto|praline|nuez|nueces|almendra|avellana|anacardo|\bnuss|nüsse|mandel|haselnuss|\bnoix|amande|noisette|marzipan|turrón|nougat/,
  pesce:
    /\bfish|tuna|salmon|\bcod\b|haddock|sardine|anchov|mackerel|trout|\bbass\b|sushi|pescado|atún|salmón|merluza|bacalao|anchoa|boquerón|caballa|trucha|\bfisch|thunfisch|lachs|kabeljau|hering|makrele|forelle|sardelle|poisson|thon\b|saumon|morue|cabillaud|anchois|maquereau|truite|surimi/,
  crostacei:
    /shrimp|prawn|lobster|\bcrab|crayfish|scampi|gamba|langost|cangrejo|camarón|garnele|hummer|krabbe|krebs|crevette|homard|crabe|écrevisse|paella/,
  molluschi:
    /mussel|clam|oyster|squid|octopus|calamar|scallop|cuttlefish|mejill|almeja|\bostra|pulpo|sepia|muschel|auster|tintenfisch|krake|moule|huître|poulpe|seiche|saint-jacques|palourde|paella/,
  soia: /\bsoy|soja|tofu|edamame|tempeh|\bmiso\b/,
  sesamo: /sesame|sésamo|sesam|sésame|tahin|hummus|houmous/,
};
/** Quali delle sue allergie c'entrano con questo cibo. Guarda il nome e, se c'è, l'etichetta. Un piatto che non le nomina non è per questo sicuro. */
export function allergieIn(p: Profilo, nome: string, etichetta: string[] = []): string[] {
  const n = inItaliano(nome).toLowerCase(),
    qui = nome.toLowerCase();
  // Quello che dichiara l'etichetta vale sempre, qualunque cosa dica il nome. E «senza lattosio» è ancora latte: le proteine ci sono.
  const detto = (x: (typeof ALLERGENI)[number]) =>
    (x.r.test(n) || (LINGUA !== 'it' && ALTROVE[x.k].test(qui))) &&
    !(LINGUA !== 'it' && SENZA[x.k]?.test(qui)) &&
    !new RegExp(`senza ${x.k}`).test(n);
  return ALLERGENI.filter(x => p.allergie?.includes(x.k) && (etichetta.includes(x.k) || detto(x))).map(x =>
    x.nome.toLowerCase(),
  );
}
