// Ricava nucleo/scaffale.json: i valori dei cibi consigliati, presi dalla tabella CIQUAL. Si rilancia solo se cambiano i codici qui sotto.
// node strumenti/scaffale.ts
import { readFileSync, writeFileSync } from 'node:fs';
const CODICI: Record<string, number> = {
  ceci: 20532,
  lenticchie: 20510,
  fagioli: 20511,
  piselli: 20084,
  hummus: 25621,
  sgombro: 25995,
  sardine: 26040,
  salmone: 26036,
  merluzzo: 26043,
  pollo: 36017,
  cosce: 36002,
  tacchino: 36304,
  macinato: 6250,
  uova: 22000,
  yogurt: 19593,
  latte: 19042,
  ricotta: 19585,
  kefir: 19865,
  mozzarella: 19590,
  avena: 9310,
  'pane-integrale': 7110,
  'pasta-integrale': 9870,
  farro: 9001,
  couscous: 9681,
  patate: 4008,
  spinaci: 20083,
  broccoli: 20057,
  minestrone: 20263,
  carote: 20009,
  pomodorini: 20172,
  insalata: 20031,
  peperoni: 20087,
  cavolfiore: 20016,
  fagiolini: 20070,
  finocchi: 20028,
  banane: 13005,
  arance: 13034,
  clementine: 13024,
  kiwi: 13021,
  mele: 13039,
  pere: 13037,
  'frutti-bosco': 13136,
  fragole: 13014,
  pesche: 13043,
  'prugne-secche': 13042,
  noci: 15005,
  mandorle: 15000,
  arachidi: 15001,
  'burro-arachidi': 15202,
};
// La tabella francese non ha lo yogurt greco colato che si vende in Italia: questi sono i valori tipici in etichetta.
const A_MANO = {
  'yogurt-greco': {
    energia_kcal: 57,
    proteine_g: 10.3,
    carboidrati_g: 3.6,
    zuccheri_g: 3.6,
    grassi_g: 0.2,
    saturi_g: 0.1,
    fibra_g: 0,
    calcio_mg: 110,
    magnesio_mg: 11,
    potassio_mg: 141,
    zinco_mg: 0.5,
    sodio_mg: 36,
    vitamina_b12_ug: 0.75,
    folato_ug: 7,
  },
};
const t = JSON.parse(readFileSync(new URL('../nucleo/tabella.json', import.meta.url), 'utf8')) as {
  chiavi: string[];
  righe: (number | string | null)[][];
};
const righe = new Map(t.righe.map(r => [Number(r[0]), r]));
const out: Record<string, Record<string, number>> = { ...A_MANO };
for (const [id, c] of Object.entries(CODICI)) {
  const r = righe.get(c);
  if (!r) throw new Error(`Manca ${id}: ${c}`);
  out[id] = Object.fromEntries(
    t.chiavi.flatMap((k, i) => (typeof r[i + 3] === 'number' ? [[k, r[i + 3] as number]] : [])),
  );
  console.log(id, '=', r[1]);
}
writeFileSync(new URL('../nucleo/scaffale.json', import.meta.url), JSON.stringify(out));
