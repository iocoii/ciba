// Lo scaffale: cibi facili da trovare in un supermercato italiano, che costano poco e chiedono poco tempo.
// I valori vengono dalla tabella CIQUAL 2020 (scaffale.json, fatto da strumenti/scaffale.ts); qui c'è solo ciò che la tabella non sa.
import { inItaliano } from './lingua.ts';
import type { Valori } from './tipi.ts';
import VALORI from './scaffale.json' with { type: 'json' };

export const GRUPPI = [
  { k: 'cereali', nome: 'Pane, pasta, patate', dura: 14 },
  { k: 'verdura', nome: 'Verdura', dura: 7 },
  { k: 'frutta', nome: 'Frutta', dura: 8 },
  { k: 'legumi', nome: 'Legumi', dura: 30 },
  { k: 'pesce', nome: 'Pesce', dura: 14 },
  { k: 'carne', nome: 'Carne', dura: 4 },
  { k: 'uova', nome: 'Uova', dura: 18 },
  { k: 'latticini', nome: 'Latte e formaggi', dura: 10 },
  { k: 'noci', nome: 'Frutta secca', dura: 30 },
  { k: 'salumi', nome: 'Salumi', dura: 7 },
  { k: 'pronti', nome: 'Piatti pronti', dura: 21 },
  { k: 'dolci', nome: 'Dolci', dura: 21 },
  { k: 'condimenti', nome: 'Condimenti', dura: 40 },
  { k: 'bevande', nome: 'Bevande', dura: 10 },
  { k: 'altro', nome: 'Altro', dura: 10 },
] as const;
export type Gruppo = (typeof GRUPPI)[number]['k'];

/** L'ordine conta: «olio di semi» è un condimento prima di essere un seme, «crocchette di pollo» sono un piatto pronto prima di essere pollo. */
const REGOLE: [Gruppo, RegExp][] = [
  [
    'pronti',
    /pizz|paella|arancin|crocchett|bastoncin|lasagn|sofficin|cordon bleu|kebab|sushi|toast\b|tramezz|panin|rustic|cannellon|calzone|supplì|panzerott|cotolett|nugget|piatto pronto|zuppa pronta|insalata di riso|poke/,
  ],
  [
    'bevande',
    /^succ|\bcola\b|aranciata|^tè\b|^the\b|energy|bevand|^acqua|caff|birra|\bvino|vodka|\bgin\b|\brum\b|spritz|cocktail|amaro\b|whisk|liquor|tisan|spremut/,
  ],
  [
    'condimenti',
    /\bolio\b|^burro(?! d)|sugo|\bsals|ketchup|maiones|senape|pat[eé]\b|pesto|aceto|\bsale\b|brodo|\bdado|panna|lievito|spezi|passata|pelati|olive|capperi|pangratt/,
  ],
  ['noci', /\bnoc[ie]|mandorl|nocciol(?!at)|arachid|pistacch|anacard|\bsemi di|frutta secca|pinoli|tahin/],
  ['cereali', /fett[ea] biscott/],
  [
    'dolci',
    /profiterol|sfogli|biscott|\btort[ae]|cioccolat|\bgelat[oi]\b|merend|cornett|brioche|crostat|nutella|caramell|pandoro|panettone|torron|budin|marmellat|miele|zucchero|tiramis|ciambell|donut|wafer|crema spalm/,
  ],
  ['legumi', /\bcec[ie]|lenticch|fagiol(?!in)|pisell|\bfave|soia|tofu|edamame|hummus|lupini|legum|tempeh/],
  [
    'pesce',
    /tonn[oi]|salmon|merluzz|sgombr|sardin|\balic[ei]|acciug|pesce|gamber|cozz|vongol|calamar|polp[oi]\b|seppi|trot[ae]\b|orat[ae]|branzin|platess|surimi|baccal|nasello/,
  ],
  ['uova', /\buov|frittat|omelette/],
  [
    'salumi',
    /prosciutt|salam[ei]|mortadell|bresaol|speck|wurstel|würstel|pancett|guancial|salsicc|carne in scatola|carne.*scatol|\bcoppa\b|nduja|affettat|lardo/,
  ],
  [
    'carne',
    /pollo|tacchin|manzo|vitell|maial|suino|braciol|hamburger|bistecc|agnell|\bcarne|rag[uù]|polpett|fegato|conigli|macinat|\blonza/,
  ],
  [
    'latticini',
    /\blatte\b|yogurt|formagg|mozzarell|parmigian|\bgrana\b|scamorz|cacioca|ricott|stracchin|pecorin|skyr|kefir|\bfeta\b|provol|gorgonz|fiocchi di latte|philadelphia|emmental|asiago|burrat|robiola/,
  ],
  [
    'cereali',
    /\bpan[ei]\b|\bpast[ae]\b|spaghett|penne|\bris[oi]|farro|\borzo|avena|cereali|muesli|cracker|grissin|cous|quinoa|polent|gnocch|piadin|focacc|tortellin|ravioli|patat|farina|gallett|friselle|taralli|mais/,
  ],
  [
    'frutta',
    /\bmel[ae]\b|banan|aranc[ei]|mandarin|clementin|\bper[ae]\b|kiwi|\buva\b|fragol|pesc(a|he)\b|albicocc|ananas|limon|frutt|\bmelon|angur|mirtill|cachi|prugn|datter|\bfich|lampon|mango|avocad|pompelm|cilieg|melagran/,
  ],
  [
    'verdura',
    /zucchin|fung|insalat|pomodor|spinac|broccol|cavol|carot|fagiolin|peperon|melanzan|cipoll|finocch|verdur|minestron|biet|carciof|\bzucca|lattug|rucola|radicch|cetriol|asparag|\bporr|sedan|cicori|\brap[ae]|scarol|contorn/,
  ],
];
export const gruppoDi = (detto: string): Gruppo => {
  const nome = inItaliano(detto);
  const n = nome.toLowerCase();
  return REGOLE.find(([, r]) => r.test(n))?.[0] ?? 'altro';
};

/** dove si tiene: decide da solo quanto dura */
export type Dove = 'dispensa' | 'frigo' | 'fresco' | 'freezer';
export interface Prodotto {
  id: string;
  nome: string;
  gruppo: Gruppo;
  /** una porzione, in grammi come si compra */ g: number;
  /** una confezione normale */ conf: number;
  dove: Dove;
  /** 1 poco, 3 di più, a porzione */ costo: 1 | 2 | 3;
  /** minuti per averlo nel piatto */ min: number;
  /** i mesi in cui è di stagione, se conta */ mesi?: number[];
  /** riconosce lo stesso cibo nel diario */ e: RegExp;
  /** come si mangia. Il primo la cui condizione è fra le tue abitudini; l'ultimo vale sempre */ usi: [
    RegExp | null,
    string,
  ][];
}
const FREDDO = [10, 11, 12, 1, 2, 3, 4],
  CALDO = [5, 6, 7, 8, 9];
const P = (
  id: string,
  nome: string,
  gruppo: Gruppo,
  g: number,
  conf: number,
  dove: Dove,
  costo: 1 | 2 | 3,
  min: number,
  e: RegExp,
  usi: [RegExp | null, string][],
  mesi?: number[],
): Prodotto => ({ id, nome, gruppo, g, conf, dove, costo, min, e, usi, ...(mesi ? { mesi } : {}) });

export const SCAFFALE: Prodotto[] = [
  P('ceci', 'Ceci in scatola', 'legumi', 120, 240, 'dispensa', 1, 3, /\bcec[ie]/, [
    [/pasta/, 'Mezza scatola nella pasta, al posto di un po’ di tonno'],
    [null, 'Scolati, con olio, limone e quello che hai'],
  ]),
  P('lenticchie', 'Lenticchie in scatola', 'legumi', 120, 240, 'dispensa', 1, 5, /lenticch/, [
    [/sugo|pomodor/, 'Scaldate nel sugo: diventano un ragù in cinque minuti'],
    [null, 'Scaldate con olio e pomodoro, col pane'],
  ]),
  P('fagioli', 'Fagioli cannellini o borlotti', 'legumi', 120, 240, 'dispensa', 1, 3, /fagiol(?!in)/, [
    [/tonno/, 'Tonno, fagioli e cipolla: una cena senza accendere niente'],
    [null, 'In insalata, o schiacciati sul pane con l’olio'],
  ]),
  P('piselli', 'Piselli surgelati', 'legumi', 150, 450, 'freezer', 1, 8, /pisell/, [
    [/pasta/, 'Nell’acqua della pasta, gli ultimi cinque minuti'],
    [/uova/, 'In padella, con un uovo sopra'],
    [null, 'In padella con un filo d’olio'],
  ]),
  P('hummus', 'Hummus', 'legumi', 60, 200, 'frigo', 2, 0, /hummus/, [
    [/pane|panin/, 'Nel panino al posto del paté'],
    [null, 'Sul pane, o con le carote'],
  ]),
  P('sgombro', 'Sgombro in scatola', 'pesce', 90, 125, 'dispensa', 1, 0, /sgombr/, [
    [/tonno/, 'Al posto del tonno: stesso uso, più vitamina D'],
    [null, 'Sul pane, o nella pasta'],
  ]),
  P('sardine', 'Sardine in scatola', 'pesce', 85, 120, 'dispensa', 1, 0, /sardin/, [
    [/tonno/, 'Al posto del tonno, una volta su due'],
    [null, 'Sul pane con pomodoro o limone'],
  ]),
  P('salmone', 'Salmone surgelato', 'pesce', 125, 250, 'freezer', 3, 12, /salmon/, [
    [null, 'In padella dal freezer, dodici minuti col coperchio'],
  ]),
  P('merluzzo', 'Merluzzo surgelato', 'pesce', 150, 400, 'freezer', 2, 12, /merluzz|nasello/, [
    [/sugo|pomodor/, 'Cotto direttamente nel sugo di pomodoro'],
    [null, 'In padella con olio e limone'],
  ]),
  P('pollo', 'Petto di pollo', 'carne', 150, 400, 'fresco', 2, 10, /pett.*pollo|pollo.*pett/, [
    [/pane|panin/, 'Cuocine il doppio: domani va nel panino'],
    [null, 'In padella, e quello che avanza è il pranzo di domani'],
  ]),
  P('cosce', 'Cosce di pollo', 'carne', 180, 600, 'fresco', 1, 40, /cosc.*pollo|sovracosc/, [
    [/patat/, 'In forno insieme alle patate, e non ci pensi più'],
    [null, 'In forno quaranta minuti, bastano per due pasti'],
  ]),
  P('tacchino', 'Fesa di tacchino', 'carne', 140, 300, 'fresco', 2, 8, /tacchin/, [
    [null, 'In padella pochi minuti, o fredda nel panino'],
  ]),
  P('macinato', 'Macinato magro di manzo', 'carne', 130, 350, 'fresco', 2, 12, /macinat|hamburger/, [
    [/pasta/, 'Col sugo che hai: un ragù veloce per due volte'],
    [null, 'In padella con pomodoro e fagioli'],
  ]),
  P('uova', 'Uova', 'uova', 110, 360, 'frigo', 1, 6, /\buov/, [
    [null, 'Strapazzate, sode o in frittata con le verdure che hai'],
  ]),
  P('yogurt-greco', 'Yogurt greco bianco', 'latticini', 170, 500, 'frigo', 2, 0, /yogurt grec|skyr/, [
    [null, 'Con frutta e avena: una colazione da più di 25 g di proteine'],
  ]),
  P('yogurt', 'Yogurt bianco', 'latticini', 200, 500, 'frigo', 1, 0, /yogurt(?! grec)/, [
    [null, 'A colazione con frutta o cereali'],
  ]),
  P(
    'latte',
    'Latte parzialmente scremato',
    'latticini',
    250,
    1000,
    'frigo',
    1,
    0,
    /\blatte\b(?!.*(?:soia|mandorl|cocco))/,
    [[null, 'Un bicchiere a colazione, o con l’avena']],
  ),
  P('ricotta', 'Ricotta', 'latticini', 100, 250, 'frigo', 1, 0, /ricott/, [
    [/pasta/, 'Sciolta nella pasta con un po’ d’acqua di cottura'],
    [/pane/, 'Sul pane, dolce o salata'],
    [null, 'Sul pane o nella pasta'],
  ]),
  P('kefir', 'Kefir', 'latticini', 200, 500, 'frigo', 2, 0, /kefir/, [[null, 'Da bere, o al posto dello yogurt']]),
  P('mozzarella', 'Mozzarella', 'latticini', 125, 125, 'frigo', 1, 0, /mozzarell/, [
    [/salumi|prosciutt/, 'Nel panino, con metà del prosciutto'],
    [null, 'Con pomodoro e pane'],
  ]),
  P('avena', 'Fiocchi d’avena', 'cereali', 50, 500, 'dispensa', 1, 2, /avena|porridge/, [
    [null, 'Con latte o yogurt e una banana: colazione pronta in due minuti'],
  ]),
  P('pane-integrale', 'Pane integrale', 'cereali', 80, 400, 'fresco', 1, 0, /pane.*(integral|segale)/, [
    [/pane bianco/, 'Al posto del pane bianco: più del doppio della fibra, stesso panino'],
    [null, 'Al posto del pane bianco'],
  ]),
  P('pasta-integrale', 'Pasta integrale', 'cereali', 90, 500, 'dispensa', 1, 10, /past.*integral/, [
    [/pasta/, 'Mezza e mezza con la tua, nella stessa pentola'],
    [null, 'Con qualunque sugo'],
  ]),
  P('farro', 'Farro', 'cereali', 80, 500, 'dispensa', 1, 25, /farro/, [
    [/tonno/, 'Una pentola per tre giorni, freddo col tonno'],
    [null, 'Una pentola per tre giorni, freddo con quello che hai'],
  ]),
  P('couscous', 'Couscous', 'cereali', 80, 500, 'dispensa', 1, 6, /cous/, [
    [null, 'Acqua bollente e cinque minuti coperto, poi ceci e verdure'],
  ]),
  P('patate', 'Patate', 'cereali', 250, 1500, 'dispensa', 1, 25, /\bpatat(?!.*(fritt|chips))/, [
    [/uova/, 'Lesse o in padella, con le uova'],
    [null, 'Lesse: durano tre giorni in frigo e vanno con tutto'],
  ]),
  P('spinaci', 'Spinaci surgelati', 'verdura', 200, 450, 'freezer', 1, 8, /spinac/, [
    [/uova/, 'In padella dal freezer, poi ci rompi dentro le uova'],
    [null, 'In padella dal freezer, con olio e limone'],
  ]),
  P(
    'broccoli',
    'Broccoli',
    'verdura',
    200,
    500,
    'fresco',
    1,
    10,
    /broccol/,
    [
      [/pasta/, 'Nell’acqua della pasta, e poi conditi insieme'],
      [null, 'Bolliti dieci minuti, con olio e limone'],
    ],
    FREDDO,
  ),
  P('minestrone', 'Minestrone surgelato', 'verdura', 300, 750, 'freezer', 1, 20, /minestron|verdur.*surgel/, [
    [/legum|fagiol|cec/, 'Con una scatola di legumi dentro: fa due cene'],
    [null, 'Venti minuti da solo sul fuoco, e bastano per due sere'],
  ]),
  P('carote', 'Carote', 'verdura', 150, 1000, 'frigo', 1, 0, /carot/, [
    [null, 'Crude, da sgranocchiare: durano due settimane in frigo'],
  ]),
  P(
    'pomodorini',
    'Pomodorini',
    'verdura',
    150,
    500,
    'fresco',
    2,
    0,
    /pomodorin|pomodori? (ciliegin|datter)/,
    [
      [/pane|panin/, 'Nel panino o sul pane'],
      [null, 'Crudi, con sale e olio'],
    ],
    CALDO,
  ),
  P('insalata', 'Insalata in busta', 'verdura', 80, 150, 'fresco', 2, 0, /insalat|lattug|rucol|valerian/, [
    [/panin|pane/, 'Una manciata nel panino, il resto di contorno'],
    [null, 'Già lavata: olio, limone, finita'],
  ]),
  P(
    'peperoni',
    'Peperoni',
    'verdura',
    200,
    500,
    'fresco',
    2,
    15,
    /peperon(?!cin)/,
    [
      [/uova/, 'In padella con le uova'],
      [null, 'In padella, o crudi a strisce'],
    ],
    CALDO,
  ),
  P(
    'cavolfiore',
    'Cavolfiore',
    'verdura',
    200,
    800,
    'fresco',
    1,
    15,
    /cavolfior/,
    [
      [/pasta/, 'Cotto con la pasta, si scioglie e fa da sugo'],
      [null, 'Al forno o bollito, con un po’ di formaggio'],
    ],
    FREDDO,
  ),
  P('fagiolini', 'Fagiolini surgelati', 'verdura', 200, 450, 'freezer', 1, 10, /fagiolin/, [
    [/tonno|uova/, 'Con uova sode o tonno'],
    [null, 'Bolliti dieci minuti, con olio e limone'],
  ]),
  P(
    'finocchi',
    'Finocchi',
    'verdura',
    200,
    600,
    'frigo',
    1,
    0,
    /finocch/,
    [
      [/pesce|tonno/, 'Crudi a fettine, col tonno'],
      [null, 'Crudi a fettine, con olio e sale'],
    ],
    FREDDO,
  ),
  P('banane', 'Banane', 'frutta', 120, 700, 'fresco', 1, 0, /banan/, [
    [null, 'Da sola come spuntino, o schiacciata nell’avena'],
  ]),
  P(
    'arance',
    'Arance',
    'frutta',
    200,
    1000,
    'frigo',
    1,
    0,
    /aranc(?!i[nt])(?!.*succo)/,
    [[null, 'Una al giorno copre quasi da sola la vitamina C']],
    [11, 12, 1, 2, 3, 4],
  ),
  P(
    'clementine',
    'Clementine',
    'frutta',
    160,
    1000,
    'frigo',
    1,
    0,
    /clementin|mandarin/,
    [[null, 'Due o tre dopo pranzo, o fra una lezione e l’altra']],
    [10, 11, 12, 1, 2],
  ),
  P(
    'kiwi',
    'Kiwi',
    'frutta',
    150,
    500,
    'frigo',
    1,
    0,
    /kiwi/,
    [[null, 'Due a colazione: tanta vitamina C e fibra']],
    [11, 12, 1, 2, 3, 4, 5],
  ),
  P(
    'mele',
    'Mele',
    'frutta',
    180,
    1000,
    'frigo',
    1,
    0,
    /\bmel[ae]\b/,
    [[null, 'In borsa: regge un giorno intero e non si schiaccia']],
    [9, 10, 11, 12, 1, 2, 3, 4],
  ),
  P(
    'pere',
    'Pere',
    'frutta',
    180,
    800,
    'frigo',
    1,
    0,
    /\bper[ae]\b/,
    [
      [/formagg|cacioca|parmig/, 'Col formaggio che hai'],
      [null, 'Come spuntino'],
    ],
    [8, 9, 10, 11, 12, 1, 2],
  ),
  P(
    'frutti-bosco',
    'Frutti di bosco surgelati',
    'frutta',
    100,
    300,
    'freezer',
    2,
    0,
    /frutti di bosco|mirtill|lampon/,
    [[null, 'Nello yogurt la sera prima, al mattino sono pronti']],
  ),
  P('fragole', 'Fragole', 'frutta', 200, 500, 'fresco', 2, 0, /fragol/, [[null, 'Da sole, o nello yogurt']], [4, 5, 6]),
  P('pesche', 'Pesche', 'frutta', 200, 1000, 'fresco', 1, 0, /pesc(a|he)\b/, [[null, 'Come spuntino']], [6, 7, 8, 9]),
  P('prugne-secche', 'Prugne secche', 'frutta', 40, 250, 'dispensa', 2, 0, /prugn/, [
    [null, 'Tre o quattro in borsa, o nell’avena'],
  ]),
  P('noci', 'Noci', 'noci', 30, 200, 'dispensa', 2, 0, /\bnoc[ie]\b(?! mosc)/, [
    [null, 'Una manciata nello yogurt o da sola'],
  ]),
  P('mandorle', 'Mandorle', 'noci', 30, 200, 'dispensa', 2, 0, /mandorl/, [
    [null, 'Una manciata in borsa per il pomeriggio'],
  ]),
  P('arachidi', 'Arachidi', 'noci', 40, 250, 'dispensa', 1, 0, /(?<!burro d.{1,2})arachid/, [
    [null, 'La frutta secca che costa meno: una manciata sono 9 g di proteine'],
  ]),
  P('burro-arachidi', 'Burro di arachidi', 'noci', 30, 350, 'dispensa', 1, 0, /burro d.{1,2}arachid/, [
    [/pane/, 'Sul pane con una banana'],
    [null, 'Un cucchiaio nell’avena o nello yogurt'],
  ]),
];

const PER = VALORI as unknown as Record<string, Valori>;
export const valoriDi = (p: Prodotto): Valori => PER[p.id] ?? {};
export const prodotto = (id: string) => SCAFFALE.find(p => p.id === id);
/** Lo stesso cibo sullo scaffale, a partire da come lo chiami tu. */
export const suScaffale = (detto: string) => {
  const nome = inItaliano(detto);
  const n = nome.toLowerCase();
  return SCAFFALE.find(p => p.e.test(n) && gruppoDi(n) === p.gruppo);
};
/** Per quanti giorni ha senso credere che sia ancora in casa. */
export const DURA: Record<Dove, number> = { fresco: 5, frigo: 12, freezer: 30, dispensa: 30 };
