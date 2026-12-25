// Band e orologi. Ciba non parla con ognuno: legge Health Connect, dove scrivono quasi tutte le loro app, e per il resto un file semplice.
import { giornoDi, type Archivio, giornoVero } from './calcoli.ts';
import type { Riga } from './tipi.ts';

/** `come`: dove si accende. Chi non è in elenco viene riconosciuto lo stesso, perché ogni dato dice da quale app arriva. */
export const APP_CORPO: { app: string; nome: string; per: string; come: string }[] = [
  {
    app: 'com.sec.android.app.shealth',
    nome: 'Samsung Health',
    per: 'Galaxy Watch, Galaxy Fit, Galaxy Ring',
    come: 'Impostazioni → Health Connect, e consenti di scrivere.',
  },
  {
    app: 'com.fitbit.FitbitMobile',
    nome: 'Google Health (Fitbit)',
    per: 'Fitbit, Pixel Watch',
    come: 'Nelle sue impostazioni apri Health Connect e accendi la sincronizzazione.',
  },
  {
    app: 'com.garmin.android.apps.connectmobile',
    nome: 'Garmin Connect',
    per: 'Garmin',
    come: 'Impostazioni → App connesse → Health Connect.',
  },
  {
    app: 'com.huami.watch.hmwatchmanager',
    nome: 'Zepp',
    per: 'Amazfit',
    come: 'Profilo → Collega account di altre app → Health Connect.',
  },
  {
    app: 'com.xiaomi.wearable',
    nome: 'Mi Fitness',
    per: 'Xiaomi e Redmi, band e orologi',
    come: 'Nelle sue impostazioni apri Health Connect e accendi passi, sonno e battito.',
  },
  {
    app: 'nodomain.freeyourgadget.gadgetbridge',
    nome: 'Gadgetbridge',
    per: 'tante band, senza cloud',
    come: 'Impostazioni → Integrazioni esterne → Health Connect: accendi l’esportazione, scegli il dispositivo e accendi «Sincronizza dopo il dispositivo».',
  },
  {
    app: 'com.withings.wiscale2',
    nome: 'Withings',
    per: 'orologi e bilance Withings',
    come: 'Nel profilo cerca Health Connect e accendi quello che vuoi scrivere.',
  },
  { app: 'fi.polar.polarflow', nome: 'Polar Flow', per: 'Polar', come: 'Impostazioni generali → Health Connect.' },
  {
    app: 'com.yf.smart.coros.dist',
    nome: 'COROS',
    per: 'COROS',
    come: 'Nel profilo cerca le app di terzi e scegli Health Connect.',
  },
  { app: 'com.whoop.android', nome: 'WHOOP', per: 'WHOOP', come: 'Nelle integrazioni scegli Health Connect.' },
  {
    app: 'com.ultrahuman.android',
    nome: 'Ultrahuman',
    per: 'Ultrahuman Ring',
    come: 'Nelle impostazioni scegli Health Connect.',
  },
  {
    app: 'com.renpho.health',
    nome: 'RENPHO Health',
    per: 'bilance Renpho',
    come: 'Nelle impostazioni scegli Health Connect.',
  },
  {
    app: 'com.google.android.apps.fitness',
    nome: 'Google Fit',
    per: 'Wear OS e telefono',
    come: 'Profilo → Impostazioni → sincronizza con Health Connect.',
  },
  {
    app: 'nl.appyhapps.healthsync',
    nome: 'Health Sync',
    per: 'Huawei e altri che da soli non scrivono',
    come: 'Scegli da dove leggere e metti Health Connect come destinazione.',
  },
];
/** App che oggi non dichiarano Health Connect, o non per tutti i modelli: se manca, serve un ponte. */
export const FORSE: Record<string, string> = {
  'com.hihonor.health': 'Honor Health',
  'com.huawei.health': 'Huawei Health',
  'com.xiaomi.hm.health': 'Zepp Life',
  'com.ouraring.oura': 'Oura',
  'com.stt.android.suunto': 'Suunto',
  'com.heytap.health.international': 'OHealth',
  'com.mobvoi.companion.at': 'Mobvoi Health',
};
export const DA_GUARDARE = [...APP_CORPO.map(x => x.app), ...Object.keys(FORSE)];
export interface Fonte {
  app: string;
  nome?: string;
  marca?: string;
  modello?: string;
  tipo?: string;
  cosa: string[];
  ultimo: string;
}
export const nomeFonte = (f: Pick<Fonte, 'app' | 'nome'>) =>
  APP_CORPO.find(x => x.app === f.app)?.nome ?? FORSE[f.app] ?? f.nome ?? f.app;
const TIPI: Record<string, string> = {
  watch: 'orologio',
  band: 'band',
  ring: 'anello',
  scale: 'bilancia',
  phone: 'telefono',
  chest: 'fascia',
};
/** «Galaxy Watch6» se il dato lo dice, altrimenti «orologio». */
export const nomeDispositivo = (f: Fonte) => {
  const m = f.modello?.trim();
  return m && !/^(unknown|null|generic)/i.test(m)
    ? f.marca && !m.toLowerCase().includes(f.marca.toLowerCase()) && f.marca.length < 14
      ? `${f.marca} ${m}`
      : m
    : (TIPI[f.tipo ?? ''] ?? null);
};

// ---- un file qualsiasi con i giorni ----
const COL: [string, RegExp][] = [
  ['date', /^(date|data|day|giorno|calendar ?date|start ?(?:date|time)|timestamp)\b/],
  ['steps', /^(?:total ?|daily ?)?(steps?|passi|step ?count)\b/],
  [
    'calories_kcal',
    /activ\w* (?:cal|kcal|energy)|(?:cal\w*|kcal|energy)\W*activ|calorie (?:attive|di movimento)|move ?cal/,
  ],
  ['resting', /rest\w* ?(?:heart|hr|bpm|puls)|(?:hr|heart ?rate|battito) ?(?:a )?(?:rest|riposo)|^rhr/],
  [
    'hr',
    /(?:avg|average|mean|medio)\W*(?:hr|heart|bpm|battito)|(?:heart ?rate|battito|hr)\W*(?:avg|average|mean|medio)/,
  ],
  [
    'sleep_h',
    /^(?!.*(?:score|qualit|start|end\b|inizio|fine|deep|\brem|light|profond|legger|awake|latenc)).*(?:sleep|sonno|asleep)\W*(?:\w+\W+)?\(?(?:h|hours?|hrs|ore)\b|hours? (?:of )?(?:sleep|asleep)|ore di sonno/,
  ],
  [
    'sleep',
    /^(?!.*(?:score|qualit|start|end\b|inizio|fine|deep|\brem|light|profond|legger|awake|latenc)).*(?:sleep|sonno|asleep)/,
  ],
  ['kg', /weight|^peso|\bkg\b/],
];
const campi = (r: string, sep: string) => {
  const o: string[] = [];
  let c = '',
    q = false;
  for (let i = 0; i < r.length; i++) {
    const x = r[i];
    if (x === '"') {
      if (q && r[i + 1] === '"') {
        c += x;
        i++;
      } else q = !q;
    } else if (x === sep && !q) {
      o.push(c.trim());
      c = '';
    } else c += x;
  }
  o.push(c.trim());
  return o;
};
const num = (x: string | undefined) => {
  const t = (x ?? '').replace(/\s/g, '');
  if (!/\d/.test(t)) return undefined;
  const v = Number(
    /^\d{1,3}([.,]\d{3})+$/.test(t) ? t.replace(/[.,]/g, '') : t.replace(',', '.').replace(/[^\d.]/g, ''),
  );
  return Number.isFinite(v) && v > 0 ? v : undefined;
};
/** Le pesate scritte a mano valgono di più: da un file entrano solo nei giorni vuoti. */
export const pesiDaFile = (a: Archivio, l: { giorno: string; kg: number }[] = []): Riga[] =>
  l.filter(p => !a.righe.has(`peso/${p.giorno}`)).map(p => ({ t: 'peso', id: p.giorno, agg: Date.now(), d: p }));
const ORE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;
export function giornoIn(t: string): string | null {
  const g = giornoScritto(t);
  return g && giornoVero(g) ? g : null;
}
function giornoScritto(t: string): string | null {
  const i = /(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  if (i) return `${i[1]}-${i[2].padStart(2, '0')}-${i[3].padStart(2, '0')}`;
  const e = /\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})\b/.exec(t);
  if (e) {
    const [g, m] = Number(e[2]) > 12 ? [e[2], e[1]] : [e[1], e[2]];
    return Number(m) <= 12 ? `${e[3]}-${m.padStart(2, '0')}-${g.padStart(2, '0')}` : null;
  }
  if (/^\d{13}$|^\d{10}$/.test(t)) return giornoDi(new Date(Number(t) * (t.length === 10 ? 1000 : 1)));
  return null;
}
/** Una tabella con una colonna della data e almeno una misura, in italiano o in inglese. È quello che esportano quasi tutti. */
export function leggiCsv(
  testo: string,
): { days: Record<string, unknown>[]; pesi: { giorno: string; kg: number }[] } | null {
  const righe = testo
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(r => r.trim());
  const i0 = righe.slice(0, 8).findIndex(r => /date|data|day|giorno|time/i.test(r) && /[,;\t]/.test(r));
  if (i0 < 0) return null;
  const sep = [',', ';', '\t'].sort((a, b) => righe[i0].split(b).length - righe[i0].split(a).length)[0];
  const testa = campi(righe[i0], sep).map(x => x.toLowerCase().replace(/_/g, ' '));
  const dove: Record<string, number> = {};
  for (const [k, r] of COL) {
    const i = testa.findIndex((t, j) => r.test(t) && !Object.values(dove).includes(j));
    if (i >= 0) dove[k] = i;
  }
  if (dove.date == null || Object.keys(dove).length < 2) return null;
  const giorni = new Map<string, Record<string, number>>();
  const pesi = new Map<string, number>();
  for (const r of righe.slice(i0 + 1)) {
    const c = campi(r, sep),
      g = giornoIn(c[dove.date] ?? '');
    if (!g) continue;
    const d = giorni.get(g) ?? {};
    const metti = (k: string, v: number | undefined, somma = false) => {
      if (v) d[k] = somma ? (d[k] ?? 0) + v : Math.max(d[k] ?? 0, v);
    };
    const s = dove.sleep_h != null ? c[dove.sleep_h] : dove.sleep != null ? c[dove.sleep] : undefined;
    const o = ORE.exec(s ?? '');
    metti('steps', num(c[dove.steps]), true);
    metti('calories_kcal', num(c[dove.calories_kcal]), true);
    metti('resting_hr_bpm', num(c[dove.resting]));
    metti('hr_avg_bpm', num(c[dove.hr]));
    const v = num(s);
    const minuti = o
      ? Number(o[1]) * 60 + Number(o[2])
      : v == null
        ? undefined
        : dove.sleep_h != null || v <= 16
          ? v * 60
          : v > 1440
            ? v / 60
            : v;
    metti('sonno', minuti && minuti <= 1200 ? minuti : undefined);
    const kg = num(c[dove.kg]);
    if (kg && kg > 25 && kg < 300) pesi.set(g, kg);
    if (Object.keys(d).length) giorni.set(g, d);
  }
  return giorni.size || pesi.size
    ? {
        days: [...giorni].map(([date, { sonno, ...d }]) => ({
          date,
          ...d,
          ...(sonno ? { sleep: { total_minutes: sonno } } : {}),
        })),
        pesi: [...pesi].map(([giorno, kg]) => ({ giorno, kg: Math.round(kg * 10) / 10 })),
      }
    : null;
}
