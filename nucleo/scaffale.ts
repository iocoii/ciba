// Lo scaffale: cibi comuni di cui si sa quanto pesa una confezione, dove si tengono e che valori hanno. Serve a riconoscere, non a consigliare.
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
  /** riconosce lo stesso cibo nel diario */ e: RegExp;
}
const P = (id: string, nome: string, gruppo: Gruppo, g: number, conf: number, dove: Dove, e: RegExp): Prodotto => ({
  id,
  nome,
  gruppo,
  g,
  conf,
  dove,
  e,
});

export const SCAFFALE: Prodotto[] = [
  P('ceci', 'Ceci in scatola', 'legumi', 120, 240, 'dispensa', /\bcec[ie]/),
  P('lenticchie', 'Lenticchie in scatola', 'legumi', 120, 240, 'dispensa', /lenticch/),
  P('fagioli', 'Fagioli cannellini o borlotti', 'legumi', 120, 240, 'dispensa', /fagiol(?!in)/),
  P('piselli', 'Piselli surgelati', 'legumi', 150, 450, 'freezer', /pisell/),
  P('hummus', 'Hummus', 'legumi', 60, 200, 'frigo', /hummus/),
  P('sgombro', 'Sgombro in scatola', 'pesce', 90, 125, 'dispensa', /sgombr/),
  P('sardine', 'Sardine in scatola', 'pesce', 85, 120, 'dispensa', /sardin/),
  P('salmone', 'Salmone surgelato', 'pesce', 125, 250, 'freezer', /salmon/),
  P('merluzzo', 'Merluzzo surgelato', 'pesce', 150, 400, 'freezer', /merluzz|nasello/),
  P('pollo', 'Petto di pollo', 'carne', 150, 400, 'fresco', /pett.*pollo|pollo.*pett/),
  P('cosce', 'Cosce di pollo', 'carne', 180, 600, 'fresco', /cosc.*pollo|sovracosc/),
  P('tacchino', 'Fesa di tacchino', 'carne', 140, 300, 'fresco', /tacchin/),
  P('macinato', 'Macinato magro di manzo', 'carne', 130, 350, 'fresco', /macinat|hamburger/),
  P('uova', 'Uova', 'uova', 110, 360, 'frigo', /\buov/),
  P('yogurt-greco', 'Yogurt greco bianco', 'latticini', 170, 500, 'frigo', /yogurt grec|skyr/),
  P('yogurt', 'Yogurt bianco', 'latticini', 200, 500, 'frigo', /yogurt(?! grec)/),
  P('latte', 'Latte parzialmente scremato', 'latticini', 250, 1000, 'frigo', /\blatte\b(?!.*(?:soia|mandorl|cocco))/),
  P('ricotta', 'Ricotta', 'latticini', 100, 250, 'frigo', /ricott/),
  P('kefir', 'Kefir', 'latticini', 200, 500, 'frigo', /kefir/),
  P('mozzarella', 'Mozzarella', 'latticini', 125, 125, 'frigo', /mozzarell/),
  P('avena', 'Fiocchi d’avena', 'cereali', 50, 500, 'dispensa', /avena|porridge/),
  P('pane-integrale', 'Pane integrale', 'cereali', 80, 400, 'fresco', /pane.*(integral|segale)/),
  P('pasta-integrale', 'Pasta integrale', 'cereali', 90, 500, 'dispensa', /past.*integral/),
  P('farro', 'Farro', 'cereali', 80, 500, 'dispensa', /farro/),
  P('couscous', 'Couscous', 'cereali', 80, 500, 'dispensa', /cous/),
  P('patate', 'Patate', 'cereali', 250, 1500, 'dispensa', /\bpatat(?!.*(fritt|chips))/),
  P('spinaci', 'Spinaci surgelati', 'verdura', 200, 450, 'freezer', /spinac/),
  P('broccoli', 'Broccoli', 'verdura', 200, 500, 'fresco', /broccol/),
  P('minestrone', 'Minestrone surgelato', 'verdura', 300, 750, 'freezer', /minestron|verdur.*surgel/),
  P('carote', 'Carote', 'verdura', 150, 1000, 'frigo', /carot/),
  P('pomodorini', 'Pomodorini', 'verdura', 150, 500, 'fresco', /pomodorin|pomodori? (ciliegin|datter)/),
  P('insalata', 'Insalata in busta', 'verdura', 80, 150, 'fresco', /insalat|lattug|rucol|valerian/),
  P('peperoni', 'Peperoni', 'verdura', 200, 500, 'fresco', /peperon(?!cin)/),
  P('cavolfiore', 'Cavolfiore', 'verdura', 200, 800, 'fresco', /cavolfior/),
  P('fagiolini', 'Fagiolini surgelati', 'verdura', 200, 450, 'freezer', /fagiolin/),
  P('finocchi', 'Finocchi', 'verdura', 200, 600, 'frigo', /finocch/),
  P('banane', 'Banane', 'frutta', 120, 700, 'fresco', /banan/),
  P('arance', 'Arance', 'frutta', 200, 1000, 'frigo', /aranc(?!i[nt])(?!.*succo)/),
  P('clementine', 'Clementine', 'frutta', 160, 1000, 'frigo', /clementin|mandarin/),
  P('kiwi', 'Kiwi', 'frutta', 150, 500, 'frigo', /kiwi/),
  P('mele', 'Mele', 'frutta', 180, 1000, 'frigo', /\bmel[ae]\b/),
  P('pere', 'Pere', 'frutta', 180, 800, 'frigo', /\bper[ae]\b/),
  P('frutti-bosco', 'Frutti di bosco surgelati', 'frutta', 100, 300, 'freezer', /frutti di bosco|mirtill|lampon/),
  P('fragole', 'Fragole', 'frutta', 200, 500, 'fresco', /fragol/),
  P('pesche', 'Pesche', 'frutta', 200, 1000, 'fresco', /pesc(a|he)\b/),
  P('prugne-secche', 'Prugne secche', 'frutta', 40, 250, 'dispensa', /prugn/),
  P('noci', 'Noci', 'noci', 30, 200, 'dispensa', /\bnoc[ie]\b(?! mosc)/),
  P('mandorle', 'Mandorle', 'noci', 30, 200, 'dispensa', /mandorl/),
  P('arachidi', 'Arachidi', 'noci', 40, 250, 'dispensa', /(?<!burro d.{1,2})arachid/),
  P('burro-arachidi', 'Burro di arachidi', 'noci', 30, 350, 'dispensa', /burro d.{1,2}arachid/),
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
