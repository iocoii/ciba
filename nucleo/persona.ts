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
  { k: 1.55, nome: 'Normale', dice: 'cammini circa un’ora al giorno' },
  { k: 1.7, nome: 'Tanto', dice: 'in piedi, o ti alleni spesso' },
  { k: 1.9, nome: 'Tantissimo', dice: 'lavoro fisico o sport ogni giorno' },
] as const;
/**
 * Il consumo di un adulto in un giorno: Dietary Reference Intakes 2023, National Academies (doi 10.17226/26818). Quattro equazioni per sesso,
 * una per ogni livello di attività, ricavate da migliaia di misure con acqua doppiamente marcata: danno il totale, senza moltiplicare niente.
 * Costante, età, altezza in cm, peso in kg.
 */
const DRI: Record<'m' | 'f', [number, number, number, number][]> = {
  m: [
    [753.07, -10.83, 6.5, 14.1],
    [581.47, -10.83, 8.3, 14.94],
    [1004.82, -10.83, 6.52, 15.91],
    [-517.88, -10.83, 15.61, 19.11],
  ],
  f: [
    [584.9, -7.01, 5.72, 11.71],
    [575.77, -7.01, 6.6, 12.14],
    [710.25, -7.01, 6.54, 12.34],
    [511.83, -7.01, 9.07, 12.56],
  ],
};
/** Quanto sbagliano su una persona sola, in kcal: lo scarto quadratico medio pubblicato. Circa due persone su tre stanno entro questo. */
export const SCARTO = { m: 339, f: 246 } as const;
/** Il centro dei quattro livelli. Fra uno e l'altro si va in linea retta: chi sta in mezzo non salta di 300 kcal per un'ora di sport. */
const PAL = [1.4, 1.6, 1.75, 2.05];
/** Quante volte il consumo da fermo costa ogni cosa: FAO/WHO/UNU 2004, tabella 5.1. Gli sport vengono dal Compendium delle attività fisiche. */
const COSTO = {
  sonno: 1,
  casa: (2.3 + 1.5 + 2.1 + 2.8) / 4,
  cammino: 3.2,
  resto: 1.4,
  lavoro: { nessuno: 1.4, seduto: 1.5, piedi: 2.2, fisico: 4.1 },
  sport: { nessuno: 1.4, forza: 4.2, misto: 6, resistenza: 8 },
};
/** Quanto ci si muove, come multiplo del riposo: la giornata messa insieme pezzo per pezzo, senza contare due volte le stesse ore. */
export function palDi(p: Profilo): number {
  const i = ATTIVITA.reduce(
    (b, x, j) => (Math.abs(x.k - (p.attivita ?? 1.55)) < Math.abs(ATTIVITA[b].k - (p.attivita ?? 1.55)) ? j : b),
    0,
  );
  if (p.livello !== 'preciso' || !p.lavoro) return PAL[i];
  const lavoro = p.lavoro === 'nessuno' ? 0 : Math.min(84, p.lavoro_ore ?? 38) / 7;
  const sport = p.sport && p.sport !== 'nessuno' ? Math.min(30, p.sport_ore ?? 0) / 7 : 0;
  // Cento passi al minuto; senza saperli, l'ora di cammino della giornata tipo FAO.
  const cammino = Math.min(6, (p.passi_solito ?? 6000) / 6000);
  // Chi lavora in piedi quei passi li fa lavorando: prendono il posto del lavoro, non si sommano.
  const dentro = p.lavoro === 'piedi' || p.lavoro === 'fisico' ? Math.min(cammino, lavoro) : 0;
  const resto = Math.max(0, 24 - 8 - 4 - lavoro - sport - (cammino - dentro));
  const ore = 8 + 4 + lavoro + sport + (cammino - dentro) + resto;
  const c = COSTO.lavoro[p.lavoro];
  const tot =
    8 * COSTO.sonno +
    4 * COSTO.casa +
    (lavoro - dentro) * c +
    dentro * Math.max(c, COSTO.cammino) +
    (cammino - dentro) * COSTO.cammino +
    sport * COSTO.sport[p.sport ?? 'nessuno'] +
    resto * COSTO.resto;
  // Oltre 2,5 non si regge a lungo: è anche dove si fermano le equazioni.
  return Math.min(2.5, tot / ore);
}
/** La percentuale di grasso, solo se torna col peso e l'altezza: nessun corpo ha più di 28 kg di massa magra per metro quadro, o meno di 11. */
export function grassoBuono(p: Profilo, kg?: number): number | undefined {
  const g = p.grasso_pct;
  if (g == null || !kg || !p.altezza_cm || g < (p.sesso === 'm' ? 3 : 8) || g > 65) return;
  const magra = (kg * (1 - g / 100)) / (p.altezza_cm / 100) ** 2;
  return magra >= 11 && magra <= 28 ? g : undefined;
}
/** Chi si allena da almeno tre ore a settimana, fra i 18 e i 35 anni: Mifflin lo sottostima in più di metà dei casi. */
const sportivo = (p: Profilo, eta: number) =>
  p.livello === 'preciso' && !!p.sport && p.sport !== 'nessuno' && (p.sport_ore ?? 0) >= 3 && eta <= 35;
/** Da dove viene il consumo da fermo, dal dato migliore al più comune. */
export function comeRiposo(p: Profilo, kg?: number, oggi = new Date()): 'misurato' | 'magra' | 'sport' | 'corpo' {
  if (p.livello === 'preciso' && p.riposo_kcal && p.riposo_kcal >= 700 && p.riposo_kcal <= 4000) return 'misurato';
  if (p.grasso_misurato && grassoBuono(p, kg) != null) return 'magra';
  return sportivo(p, etaDi(p, oggi) ?? 99) ? 'sport' : 'corpo';
}
/**
 * Quanto si spende da fermi: misurato, se c'è; dalla massa magra, se il grasso l'ha misurato qualcuno per bene (Katch-McArdle);
 * ten Haaf e Weijs 2014 per chi fa sport (doi 10.1371/journal.pone.0108460); per tutti gli altri Mifflin-St Jeor.
 */
export function riposoFormula(p: Profilo, kg?: number, oggi = new Date()): number | null {
  const eta = etaDi(p, oggi);
  if (!kg || !p.altezza_cm || !eta || !p.sesso || eta < 18 || p.gravidanza) return null;
  const come = comeRiposo(p, kg, oggi);
  if (come === 'misurato') return p.riposo_kcal!;
  if (come === 'magra') return 370 + 21.6 * kg * (1 - grassoBuono(p, kg)! / 100);
  if (come === 'sport') return 29.28 + 11.94 * kg + 5.88 * p.altezza_cm - 8.13 * eta + (p.sesso === 'm' ? 191.03 : 0);
  return 10 * kg + 6.25 * p.altezza_cm - 5 * eta + (p.sesso === 'm' ? 5 : -161);
}
/** Il consumo di un giorno. È una stima di partenza: poi la correggono i dati. */
export function consumoFormula(p: Profilo, kg?: number, oggi = new Date()): number | null {
  const r = riposoFormula(p, kg, oggi),
    eta = etaDi(p, oggi);
  if (!r || !kg || !eta) return null;
  const pal = palDi(p);
  // Con un riposo misurato si parte da quello. Le equazioni DRI valgono dai 19 anni.
  if (comeRiposo(p, kg, oggi) === 'misurato' || eta < 19) return r * pal;
  const di = (i: number) => {
    const [c, a, h, w] = DRI[p.sesso!][i];
    return c + a * eta + h * p.altezza_cm! + w * kg;
  };
  const j = PAL.findIndex(x => x >= pal);
  if (j === 0) return di(0);
  if (j < 0) return di(3);
  const q = (pal - PAL[j - 1]) / (PAL[j] - PAL[j - 1]);
  // Mai sotto il minimo con cui si vive muovendosi poco: a pesi estremi una retta può sbagliare.
  return Math.max(r * 1.2, di(j - 1) * (1 - q) + di(j) * q);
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
  const cibo = [...radici(n), ...radici(qui)];
  return [
    ...ALLERGENI.filter(x => p.allergie?.includes(x.k) && (etichetta.includes(x.k) || detto(x))).map(x =>
      x.nome.toLowerCase(),
    ),
    // Di quelle scritte a mano si sa solo il nome: basta che tutte le sue parole siano nel cibo.
    ...(p.allergie_mie ?? [])
      .filter(x => radici(x).length > 0 && radici(x).every(w => cibo.includes(w)))
      .map(x => x.toLowerCase()),
  ];
}
/** «Fragole» e «fragola», «strawberries» e «strawberry»: conta la radice. */
const radici = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 2 && !/^(?:del|della|dei|delle|con|the|and|les|des|los|las|der|die|das|und)$/.test(w))
    .map(w => w.replace(/(?:h?[ei]|ies|es|s|[aoy]|en|n)$/, '') || w);
/** Tutte, per nome: è quello che si dice a un modello. */
export const nomiAllergie = (p: Profilo) => [
  ...ALLERGENI.filter(x => p.allergie?.includes(x.k)).map(x => x.nome.toLowerCase()),
  ...(p.allergie_mie ?? []),
];
