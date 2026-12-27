// Dodici settimane inventate, per far vedere l'app piena a chi la apre da un link. I valori dei cibi vengono dallo scaffale (CIQUAL).
import scaffale from '../../nucleo/scaffale.json';
import { giornoDi } from '../../nucleo/calcoli.ts';
import { slug } from '../../nucleo/applica.ts';
import { compra } from '../../nucleo/dispensa.ts';
import { NUTRIENTI } from '../../nucleo/tipi.ts';
import type { Momento, Riga, Tipi, Tipo, Valori, Voce } from '../../nucleo/tipi.ts';

const S = scaffale as Record<string, Valori>;
const NOMI: Record<string, string> = {
  avena: 'Fiocchi d’avena',
  latte: 'Latte',
  banane: 'Banana',
  'yogurt-greco': 'Yogurt greco',
  'frutti-bosco': 'Frutti di bosco',
  noci: 'Noci',
  'pasta-integrale': 'Pasta integrale',
  lenticchie: 'Lenticchie',
  ceci: 'Ceci',
  pomodorini: 'Pomodorini',
  pollo: 'Petto di pollo',
  patate: 'Patate',
  broccoli: 'Broccoli',
  uova: 'Uova',
  'pane-integrale': 'Pane integrale',
  spinaci: 'Spinaci',
  salmone: 'Salmone',
  couscous: 'Couscous',
  mele: 'Mela',
  mozzarella: 'Mozzarella',
  insalata: 'Insalata',
};
type Piatto = [titolo: string, voci: [k: string, grammi: number][]];
const COLAZIONI: Piatto[] = [
  [
    'Avena, latte e banana',
    [
      ['avena', 60],
      ['latte', 250],
      ['banane', 120],
    ],
  ],
  [
    'Yogurt con frutti di bosco e noci',
    [
      ['yogurt-greco', 200],
      ['frutti-bosco', 100],
      ['noci', 25],
      ['avena', 40],
    ],
  ],
];
const PRANZI: Piatto[] = [
  [
    'Pasta e lenticchie',
    [
      ['pasta-integrale', 220],
      ['lenticchie', 180],
      ['pomodorini', 100],
    ],
  ],
  [
    'Couscous con ceci e verdure',
    [
      ['couscous', 230],
      ['ceci', 150],
      ['pomodorini', 120],
      ['spinaci', 80],
    ],
  ],
  [
    'Pane, mozzarella e insalata',
    [
      ['pane-integrale', 130],
      ['mozzarella', 125],
      ['insalata', 100],
      ['pomodorini', 100],
    ],
  ],
];
const CENE: Piatto[] = [
  [
    'Pollo, patate e broccoli',
    [
      ['pollo', 180],
      ['patate', 300],
      ['broccoli', 180],
    ],
  ],
  [
    'Uova, pane e spinaci',
    [
      ['uova', 150],
      ['pane-integrale', 110],
      ['spinaci', 200],
    ],
  ],
  [
    'Salmone con patate',
    [
      ['salmone', 160],
      ['patate', 280],
      ['insalata', 100],
    ],
  ],
];
/** Quelli che darebbe un modello: stretti sulle proteine, larghi su vitamine e minerali. */
const marginiEsempio = (v: Voce[]) =>
  Object.fromEntries(
    NUTRIENTI.flatMap(({ k }) => {
      const t = v.reduce((s, x) => s + ((x.per100[k] ?? 0) * x.grammi) / 100, 0);
      const [giu, su] = /^vitamina/.test(k) ? [0.5, 1.6] : /_[mu]g$/.test(k) ? [0.65, 1.4] : [0.83, 1.2];
      return t > 0 && k !== 'energia_kcal' ? [[k, [t * giu, t * su]] as const] : [];
    }),
  );
/** Sempre gli stessi numeri: chi ricarica rivede lo stesso diario. */
const caso = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

export function righeEsempio(adesso = new Date()): Riga[] {
  const righe: Riga[] = [];
  const metti = <T extends Tipo>(t: T, id: string, d: Tipi[T]) =>
    righe.push({ t, id, agg: adesso.getTime() - 1000, d } as unknown as Riga);
  metti('profilo', 'io', {
    iniziato: true,
    sesso: 'f',
    anno_nascita: adesso.getFullYear() - 29,
    altezza_cm: 168,
    attivita: 1.55,
    energia_kcal: 2050,
    proteine_g: 100,
    ritmo_kg: 0,
  });
  for (const [k, nome] of Object.entries(NOMI)) metti('alimento', k, { nome, per100: S[k], fonte: 'catalogo' });
  for (let i = 83; i >= 0; i--) {
    const g = new Date(adesso);
    g.setDate(g.getDate() - i);
    const giorno = giornoDi(g);
    const festa = [0, 6].includes(g.getDay()) ? 1.22 : 1;
    // Nessuno mangia sempre allo stesso minuto: ogni pasto si sposta un po'.
    const verso = (ora: string, n: number, largo: number) => {
      const [h, m] = ora.split(':').map(Number);
      const t = h * 60 + m + Math.round(((caso(i * 17 + n * 53) - 0.5) * largo) / 5) * 5;
      return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    };
    const pasto = (momento: Momento, verso_: string, [titolo, voci]: Piatto, n: number) => {
      const ora = i === 0 ? verso_ : verso(verso_, n, [0, 80, 100, 130, 110][n]);
      if (i === 0 && ora > adesso.toTimeString().slice(0, 5)) return;
      const v: Voce[] = voci.map(([k, grammi], j) => {
        const q = Math.round((grammi * festa * (0.8 + 0.26 * caso(i * 31 + n * 7 + j) + 0.1 * caso(i * 13))) / 5) * 5;
        return {
          nome: NOMI[k],
          alimento: k,
          grammi: q,
          min: Math.round(q * 0.82),
          max: Math.round(q * 1.24),
          come: 'stimata',
          per100: S[k],
        };
      });
      const kcal = v.reduce((s, x) => s + ((x.per100.energia_kcal ?? 0) * x.grammi) / 100, 0);
      const [h, m] = ora.split(':').map(Number);
      metti('pasto', `esempio-${giorno}-${momento}`, {
        giorno,
        ora,
        momento,
        titolo,
        voci: v,
        margine: { min: Math.round((kcal * 0.85) / 10) * 10, max: Math.round((kcal * 1.2) / 10) * 10 },
        margini: marginiEsempio(v),
        fonte: { tipo: 'json' },
        creato: new Date(g).setHours(h, m, 0, 0),
      });
    };
    pasto('colazione', '07:50', COLAZIONI[i % 2], 1);
    pasto('pranzo', '13:10', PRANZI[i % 3], 2);
    if (i % 3 !== 1)
      pasto(
        'spuntino',
        '17:00',
        [
          'Mela e noci',
          [
            ['mele', 170],
            ['noci', 25],
          ],
        ],
        3,
      );
    pasto('cena', '20:15', CENE[(i + 1) % 3], 4);
    if (i % 3 === 2)
      metti('peso', giorno, { giorno, kg: Math.round((63.2 + i * 0.016 + 0.5 * (caso(i + 400) - 0.5)) * 10) / 10 });
    const bevi = (ora: string, nome: string, ml: number, caffeina_mg?: number) => {
      if (i === 0 && ora > adesso.toTimeString().slice(0, 5)) return;
      metti('sorso', `esempio-${giorno}-${ora}`, { giorno, ora, nome, ml, ...(caffeina_mg ? { caffeina_mg } : {}) });
    };
    bevi('08:00', 'Espresso', 30, 63);
    bevi('11:00', 'Acqua', 500);
    bevi('14:00', 'Espresso', 30, 63);
    bevi('16:00', 'Acqua', 500);
    if (caso(i + 90) > 0.35) bevi('19:00', 'Acqua', 500);
  }
  const fa = (n: number) => {
    const g = new Date(adesso);
    g.setDate(g.getDate() - n);
    return giornoDi(g);
  };
  const preso = (id: string, nome: string, n: number, prezzo: number, dura?: number) =>
    metti('dispensa', `esempio-${id}`, {
      ...compra(nome, fa(n), '18:30', { prezzo, negozio: 'il mercato', dura }),
    });
  preso('latte1', 'Latte', 17, 1.35);
  preso('latte2', 'Latte', 9, 1.35, 6);
  preso('banane1', 'Banane', 15, 1.6);
  preso('banane2', 'Banane', 8, 1.7, 6);
  preso('noci', 'Noci', 3, 3.9);
  preso('lenticchie', 'Lenticchie in scatola', 3, 0.85);
  preso('spinaci', 'Spinaci', 3, 1.8, 5);
  preso('uova', 'Uova', 3, 2.2);
  preso('pasta', 'Pasta integrale', 3, 0.99);
  ['Pane integrale', 'Pomodorini', 'Petto di pollo', 'Mele'].forEach((nome, i) =>
    metti('lista', slug(nome), { nome, creato: adesso.getTime() - 9000 + i, ...(i === 3 ? { preso: true } : {}) }),
  );
  return righe;
}
