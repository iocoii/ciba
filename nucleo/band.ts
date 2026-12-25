import type { Archivio } from './calcoli.ts';
import { dataDi, giornoDi, oraDi, giornoVero } from './calcoli.ts';
import type { Band, Riga } from './tipi.ts';

type Serie = { time?: string; value?: number }[];
interface Sonno {
  total_minutes?: unknown;
  start?: string | null;
  end?: string | null;
  deep_minutes?: unknown;
  rem_minutes?: unknown;
  light_minutes?: unknown;
  stages?: { stage?: string; start?: string; end?: string }[];
}
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined);
const FASI: Record<string, string> = { deep: 'p', rem: 'r', light: 'l' };

/** La notte come una riga sola: «l38p3r5…», cioè fase e minuti di fila. Un buco fra due fasi conta come sveglio. */
function fasi(s: Sonno): string {
  const l: [string, number][] = [];
  const metti = (f: string, m: number) => {
    if (m < 0.5) return;
    const u = l.at(-1);
    if (u?.[0] === f) u[1] += m;
    else l.push([f, m]);
  };
  let fino = s.start ? Date.parse(s.start) : NaN;
  for (const x of [...(s.stages ?? [])].sort((a, b) => Date.parse(a.start ?? '') - Date.parse(b.start ?? ''))) {
    const a = Date.parse(x.start ?? ''),
      b = Date.parse(x.end ?? '');
    if (!(b > a)) continue;
    if (a > fino) metti('s', (a - fino) / 6e4);
    metti(FASI[x.stage ?? ''] ?? 's', (b - Math.max(a, fino || a)) / 6e4);
    fino = Math.max(fino || b, b);
  }
  return l.map(([f, m]) => `${f}${Math.round(m)}`).join('');
}
export const leggiFasi = (s: string) =>
  [...s.matchAll(/([prls])(\d+)/g)].map(m => ({ f: m[1] as 'p' | 'r' | 'l' | 's', min: Number(m[2]) }));

/** Media di ogni ora. Meno di due letture in un'ora non bastano: resta vuota. */
function perOra(l: Serie): (number | null)[] | undefined {
  const s = Array.from({ length: 24 }, () => [0, 0]);
  for (const x of l) {
    const d = new Date(x.time ?? '');
    if (!n(x.value) || Number.isNaN(+d)) continue;
    const h = s[d.getHours()];
    h[0] += x.value!;
    h[1]++;
  }
  const o = s.map(([t, q]) => (q > 1 ? Math.round(t / q) : null));
  return o.some(x => x != null) ? o : undefined;
}

const somma = (l: Serie) => l.reduce((t, x) => t + (x.value ?? 0), 0);
const dopo = (g: string) => {
  const d = dataDi(g);
  d.setDate(d.getDate() + 1);
  return giornoDi(d);
};
/** Quando la band è letta dal telefono con Health Connect, la riga ha un altro nome: così le due fonti non si cancellano a vicenda. */
export const DA_SALUTE = '~salute';
/** Giorni arrivati da un file o da un programma. */
export const DA_FILE = '~file';

/** Legge i giorni della band (dashboard.json, o la lettura di Health Connect). Un valore assente resta assente: mai zero. */
export function righeBand(x: unknown, agg = Date.now()): Riga<'band'>[] {
  const q = x as { days?: Record<string, unknown>[]; fonte?: string };
  if (!Array.isArray(q?.days)) throw new Error('Non è il file della band.');
  const salute = q.fonte === 'salute' || q.fonte === 'file';
  const coda = q.fonte === 'salute' ? DA_SALUTE : q.fonte === 'file' ? DA_FILE : '';
  // Molti orologi non scrivono il battito a riposo. Se non c'è mai, si prende la media dell'ora più calma della notte: vale contro sé stessa, non contro altri.
  const senzaRiposo = !q.days.some(g => n(g.resting_hr_bpm));
  const calma = (h?: (number | null)[]) => {
    const x = (h ?? []).slice(0, 9).filter((v): v is number => v != null && v > 30);
    return x.length >= 3 ? Math.min(...x) : undefined;
  };
  const giorni = new Map(
    q.days.map(g => [String(g.date ?? ''), g] as const).filter(([g]) => /^20[2-9]\d/.test(g) && giornoVero(g)),
  );
  const serie = (g?: Record<string, unknown>) => (Array.isArray(g?.steps_series) ? (g.steps_series as Serie) : []);
  const breve = (g?: Record<string, unknown>) =>
    salute || (g?.provenance as { steps?: string })?.steps === 'daily_summary';
  // Al cambio dell'ora il riepilogo della band finisce sul giorno prima. Si riconosce perché ha esattamente i passi del giorno dopo.
  const slittato = (id: string) => {
    const g = giorni.get(id);
    const t = n(g?.steps),
      s = serie(giorni.get(dopo(id)));
    return !!t && breve(g) && somma(serie(g)) !== t && s.length > 0 && somma(s) === t;
  };
  const riepilogo = (id: string) => {
    const ieri = [...giorni.keys()].find(k => dopo(k) === id);
    if (ieri && slittato(ieri)) return giorni.get(ieri);
    const g = giorni.get(id);
    return slittato(id) ? undefined : g;
  };
  const out: Riga<'band'>[] = [];
  for (const [id, g] of giorni) {
    const d: Band = {};
    const metti = <K extends keyof Band>(k: K, v: Band[K] | undefined) => {
      if (v != null) d[k] = v;
    };
    const r = riepilogo(id);
    const sp = serie(g);
    const visti = somma(sp);
    const hr = Array.isArray(g.hr) ? (g.hr as Serie) : [];
    metti('passi', n(Math.max(visti, r && breve(r) ? (n(r.steps) ?? 0) : sp.length ? 0 : (n(g.steps) ?? 0))));
    const ore = Array.isArray(g.steps_hours)
      ? (g.steps_hours as number[])
      : (() => {
          const o = Array<number>(24).fill(0);
          for (const x of sp) {
            const t = new Date(x.time ?? '');
            if (!Number.isNaN(+t)) o[t.getHours()] += x.value ?? 0;
          }
          return o;
        })();
    if (d.passi && ore.reduce((t, x) => t + x, 0) > d.passi * 0.8) metti('passi_ore', ore.map(Math.round));
    metti('kcal', n(r?.calories_kcal));
    metti('battito_riposo', n(r?.resting_hr_bpm));
    metti('battito_medio', n(r?.hr_avg_bpm) ?? (hr.length > 20 ? n(somma(hr) / hr.length) : undefined));
    metti('battito_ore', Array.isArray(g.hr_hours) ? (g.hr_hours as (number | null)[]) : perOra(hr));
    if (senzaRiposo) metti('battito_riposo', calma(d.battito_ore));
    const s = (g.sleep ?? {}) as Sonno;
    metti('sonno_min', n(s.total_minutes));
    if (d.sonno_min && s.start && s.end) {
      d.sonno_da = oraDi(new Date(s.start));
      d.sonno_a = oraDi(new Date(s.end));
      metti('sonno_profondo_min', n(s.deep_minutes));
      metti('sonno_rem_min', n(s.rem_minutes));
      metti('sonno_leggero_min', n(s.light_minutes));
      const f = fasi(s);
      if (f) d.fasi = f;
    }
    metti(
      'ore',
      n((g.coverage as { hr_avg_bpm?: { observed_hours?: unknown } })?.hr_avg_bpm?.observed_hours) ??
        (d.battito_ore ? d.battito_ore.filter(x => x != null).length : undefined),
    );
    const fine =
      typeof g.until === 'string'
        ? g.until
        : [hr, sp]
            .map(l => l.at(-1)?.time ?? '')
            .sort()
            .at(-1);
    if (fine) {
      const t = new Date(fine);
      if (!Number.isNaN(+t) && giornoDi(t) === id) d.fino = oraDi(t);
    }
    if (Object.keys(d).some(k => !['ore', 'fino', 'battito_ore', 'passi_ore'].includes(k)))
      out.push({ t: 'band', id: id + coda, agg, d });
  }
  return out;
}

/** Il corpo in un giorno, da qualunque fonte: vale la band, e quello che non ha lo mette il telefono. */
export function bandDi(a: Archivio, g: string): Band | undefined {
  const l = [a.prendi('band', g)?.d, a.prendi('band', g + DA_SALUTE)?.d, a.prendi('band', g + DA_FILE)?.d].filter(
    (x): x is Band => !!x,
  );
  if (l.length < 2) return l[0];
  const piu = l.reduce((x, y) => ((y.passi ?? 0) > (x.passi ?? 0) ? y : x));
  return {
    ...(Object.assign({}, ...l.slice().reverse()) as Band),
    passi: piu.passi,
    passi_ore: piu.passi_ore ?? l.find(x => x.passi_ore)?.passi_ore,
    ore: Math.max(...l.map(x => x.ore ?? 0)) || undefined,
    fino: l
      .map(x => x.fino)
      .filter(x => !!x)
      .sort()
      .at(-1),
  };
}
/** Un allenamento letto da un'altra app che non può essere vero, per esempio una registrazione dimenticata accesa per un giorno. */
export const allenamentoStrano = (x: { minuti?: number; kcal?: number }) =>
  !x.minuti || x.minuti < 5 || x.minuti > 480 || (x.kcal != null && x.minuti > 60 && x.kcal / x.minuti < 0.5);
export const giorniBand = (a: Archivio) => [...new Set(a.tutte('band').map(x => x.id.slice(0, 10)))].sort();

/** Sotto le 12 ore al polso passi e calorie del giorno dicono poco: si vedono, ma non entrano nelle medie. */
export const pocoPortata = (b?: Band) => b?.ore != null && b.ore < 12;
export const giorniFa = (g: string, oggi = giornoDi(new Date())) =>
  Math.round((dataDi(oggi).getTime() - dataDi(g).getTime()) / 864e5);
export function quantoFa(g: string, oggi?: string): string {
  const d = giorniFa(g, oggi);
  return d <= 0
    ? 'oggi'
    : d === 1
      ? 'ieri'
      : d < 14
        ? `${d} giorni fa`
        : d < 46
          ? `${Math.round(d / 7)} settimane fa`
          : `${Math.round(d / 30.4)} mesi fa`;
}
/** Da quando a quando ci sono dati, e se la band è ferma: nessun numero vecchio deve sembrare di oggi. */
export function statoBand(a: Archivio, oggi = giornoDi(new Date())) {
  const g = giorniBand(a);
  if (!g.length) return null;
  const ultimo = g.at(-1)!;
  const d = giorniFa(ultimo, oggi);
  return { primo: g[0], ultimo, giorni: g.length, giorniFa: d, ferma: d > 2 };
}
/** La giornata della band in breve, per gli agenti e le altre chat. */
export function bandBreve(b?: Band) {
  if (!b) return null;
  const { battito_ore: _o, passi_ore: _p, fino: _i, fasi: _f, sonno_da, sonno_a, ore, ...x } = b;
  return {
    ...x,
    ...(sonno_da ? { sonno: `${sonno_da}-${sonno_a}` } : {}),
    ...(ore != null ? { ore_al_polso: ore } : {}),
  };
}
