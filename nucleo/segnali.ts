// Che cosa si nota nei numeri. Due specie: quello che si può dire con certezza, perché è un conto, e quello che i numeri mostrano
// ma non spiegano. Il secondo non diventa mai una frase sicura: è una domanda pronta per il modello, se la persona vuole farla.
// Ogni regola ha una soglia scritta qui, vuole abbastanza dati, e tace se non li ha.
import type { Archivio } from './calcoli.ts';
import {
  alimentiUsati,
  bereDel,
  dataDi,
  giornoDi,
  somma,
  sommaPasti,
  spostaGiorno,
  ultimoPeso,
  valoreVoce,
} from './calcoli.ts';
import { bandDi } from './band.ts';
import { abitudini, acquaDi, caffe, completo, confronti, consumo, inOre, obiettivo, SOGLIA_LETTO } from './corpo.ts';
import { inCasa, stessaCosa } from './dispensa.ts';
import { allergieIn, consumoFormula, nonScende, ritmoSano } from './persona.ts';
import { dieta, nomeCorto } from './spesa.ts';
import { gruppoDi, suScaffale, valoriDi } from './scaffale.ts';
import { RIF_CAFFEINA } from './tipi.ts';

export interface Segnale {
  /** sempre uguale per la stessa cosa: serve a non ripeterla */ id: string;
  certo: boolean;
  titolo: string;
  testo: string;
  /** più alto, prima si vede */ peso: number;
  /** per quanti giorni non si ripete dopo averla letta */ pausa: number;
  apri?: { tipo: 'pasto' | 'alimento'; id: string } | { tipo: 'corpo' | 'bere' | 'peso' };
  /** solo per gli incerti: i numeri esatti da dare al modello, e i giorni a cui si riferiscono */ fatti?: string;
  periodo?: { da: string; a: string };
}
const N = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' }),
  N1 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
const n = (x: number) => N.format(x),
  k = (x: number) => N.format(Math.round(x / 10) * 10);
const media = (l: number[]) => l.reduce((s, x) => s + x, 0) / l.length;
const e = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);
const ore = (o: string) => Number(o.slice(0, 2)) + Number(o.slice(3, 5)) / 60;
interface Giorno {
  g: string;
  kcal: number;
  prot: number;
}

export function segnali(a: Archivio, adesso = new Date()): Segnale[] {
  const oggi = giornoDi(adesso),
    h = adesso.getHours() + adesso.getMinutes() / 60,
    p = a.profilo(),
    ritmo = ritmoSano(p, ultimoPeso(a, oggi)?.kg, adesso);
  const out: Segnale[] = [];
  const certo = (id: string, peso: number, pausa: number, titolo: string, testo: string, apri?: Segnale['apri']) => {
    out.push({ id, certo: true, titolo, testo, peso, pausa, ...(apri ? { apri } : {}) });
  };
  const incerto = (id: string, peso: number, titolo: string, testo: string, fatti: string, da: string, fino = oggi) => {
    out.push({ id, certo: false, titolo, testo, peso, pausa: 21, fatti, periodo: { da, a: fino } });
  };
  const giorni = [...new Set(a.tutte('pasto').map(x => x.d.giorno))]
    .filter(g => g <= oggi && g > spostaGiorno(oggi, -60))
    .sort();
  const interi: Giorno[] = giorni
    .filter(g => g < oggi && completo(a, g).si)
    .map(g => {
      const v = sommaPasti(a.pastiDel(g).map(x => x.d)).valori;
      return { g, kcal: v.energia_kcal ?? 0, prot: v.proteine_g ?? 0 };
    })
    .filter(x => x.kcal > 0);
  const recenti = interi.filter(x => x.g >= spostaGiorno(oggi, -14));
  const pastiOggi = a.pastiDel(oggi);
  const casa = inCasa(a, adesso);
  const usati = alimentiUsati(a);

  // ---- certi ----
  // Un'allergia dichiarata vale più di tutto il resto, e si ripete ogni volta che ricapita.
  for (const g of [oggi, spostaGiorno(oggi, -1)])
    for (const r of a.pastiDel(g)) {
      const m = new Set(r.d.voci.flatMap(v => allergieIn(p, v.nome, a.prendi('alimento', v.alimento)?.d.allergeni)));
      if (m.size)
        certo(
          `allergia-${r.id}`,
          100,
          60,
          `${r.d.titolo}: ${e([...m])}`,
          `Hai segnato un’allergia e qui il nome la richiama. Ricontrolla l’etichetta: dal nome non si può essere sicuri, né in un senso né nell’altro.`,
          { tipo: 'pasto', id: r.id },
        );
    }
  // Una quantità fuori scala è quasi sempre un errore di battitura o di stima.
  for (const r of pastiOggi)
    for (const v of r.d.voci) {
      if (v.come === 'corretta') continue;
      const u = usati.find(x => x.id === v.alimento);
      const kc = valoreVoce(v, 'energia_kcal') ?? 0;
      if ((u && u.volte >= 4 && u.porzione && v.grammi >= u.porzione * 3 && kc > 200) || kc > 1600) {
        certo(
          `strano-${r.id}-${v.alimento}`,
          90,
          60,
          `${n(v.grammi)} g di ${nomeCorto(v.nome).toLowerCase()}?`,
          u?.porzione && v.grammi >= u.porzione * 3
            ? `Di solito ne prendi ${n(u.porzione)}. Se è giusto così, lascia stare.`
            : `Da solo fa ${k(kc)} kcal. Se è giusto così, lascia stare.`,
          { tipo: 'pasto', id: r.id },
        );
        break;
      }
    }
  // La sera, se manca un pezzo che si può ancora mettere, si dice con che cosa: prima quello che c'è forse in casa, poi quello che mangia di solito.
  if (h >= 17 && h < 23 && pastiOggi.length) {
    const v = sommaPasti(pastiOggi.map(x => x.d)).valori,
      ob = obiettivo(a, oggi, adesso).energia;
    const manca = (p.proteine_g ?? 0) - (v.proteine_g ?? 0),
      resta = ob ? ob - (v.energia_kcal ?? 0) : Infinity;
    if (manca >= 20 && resta >= 150) {
      const idee = proteine(
        a,
        manca,
        casa.filter(c => c.certo >= 0.32).map(c => c.d.nome),
      );
      certo(
        'sera-proteine',
        60,
        1,
        `Mancano ${n(manca)} g di proteine`,
        idee.length ? `Per esempio ${e(idee)}.` : 'Un secondo di carne, pesce, uova o legumi ne porta 20 o 30.',
      );
    } else if (ritmo > 0 && resta >= 600 && h >= 20 && ob)
      certo(
        'sera-kcal',
        50,
        1,
        `Mancano ${k(resta)} kcal`,
        'Stai cercando di salire di peso: uno spuntino denso prima di dormire, come yogurt con frutta secca, ne recupera metà.',
      );
  }
  const bev = bereDel(a, oggi);
  const maxC = p.caffeina_mg ?? RIF_CAFFEINA;
  if (bev.caffeina > maxC)
    certo(
      'caffeina-oggi',
      65,
      1,
      `${n(bev.caffeina)} mg di caffeina oggi`,
      `Hai superato i ${n(maxC)}${p.caffeina_mg ? ' che ti sei dato' : ', la quantità che EFSA non associa a rischi negli adulti sani'}.`,
      { tipo: 'bere' },
    );
  const sette = Array.from({ length: 7 }, (_, i) => spostaGiorno(oggi, -1 - i));
  {
    const c = sette
      .filter(g => bereDel(a, g).caffeina > 0)
      .map(g => ({ g, c: caffe(a, g, 0.001, adesso) }))
      .filter(x => x.c.noto && x.c.aLetto > SOGLIA_LETTO);
    if (c.length >= 3)
      certo(
        'caffeina-sera',
        45,
        14,
        'Caffeina ancora in circolo quando dormi',
        `In ${c.length} giorni degli ultimi sette ne avevi più di ${SOGLIA_LETTO} mg all’ora in cui ti addormenti. Anticipare l’ultimo caffè costa poco e può valere un po’ di sonno.`,
        { tipo: 'bere' },
      );
  }
  {
    const nt = sette.slice(0, 3).map((g, i) => bandDi(a, i ? sette[i - 1] : oggi)?.sonno_min);
    const s = abitudini(a, oggi)?.sonno_min;
    if (nt.every((x): x is number => x != null && (x < 360 || (s != null && x < s - 60))))
      certo(
        'notti-corte',
        48,
        7,
        'Tre notti corte di fila',
        `In media ${inOre(media(nt))}. In questi giorni è normale avere più fame, ma il corpo non consuma di più: conviene puntare su cose che saziano.`,
        { tipo: 'corpo' },
      );
  }
  {
    const b = sette.map(g => bereDel(a, g)).filter(x => x.voci.some(v => v.acqua));
    const q = acquaDi(a, oggi, adesso).base;
    if (b.length >= 4 && media(b.map(x => x.ml)) < q * 0.55)
      certo(
        'acqua-poca',
        40,
        14,
        'Bevi poco, o lo segni poco',
        `Nei giorni in cui l’hai segnata, in media ${N1.format(media(b.map(x => x.ml)) / 1000)} litri su ${N1.format(q / 1000)}. Un bicchiere a ogni pasto ne aggiunge mezzo.`,
        { tipo: 'bere' },
      );
  }
  if (recenti.length >= 4 && p.proteine_g) {
    const s = recenti
      .map(x => {
        const m = a.pastiDel(x.g).map(q => ({ m: q.d.momento, v: somma(q.d.voci).valori.proteine_g ?? 0 }));
        const per = ['colazione', 'pranzo', 'cena', 'spuntino']
          .map(q => [q, m.filter(y => y.m === q).reduce((t, y) => t + y.v, 0)] as const)
          .sort((q, y) => y[1] - q[1])[0];
        return { q: per[0], f: per[1] / (x.prot || 1) };
      })
      .filter(x => x.f > 0.55);
    const q = s.filter(x => x.q === s[0]?.q);
    if (q.length >= recenti.length * 0.6)
      certo(
        'proteine-insieme',
        30,
        21,
        `Le proteine arrivano quasi tutte a ${q[0].q}`,
        `Più di metà in un pasto solo, in ${q.length} giorni su ${recenti.length}. Metterne 20 o 25 g anche negli altri è il modo più facile di arrivare al totale.`,
      );
    const giu = recenti.filter(x => x.prot < p.proteine_g! * 0.75);
    if (giu.length >= 3 && giu.length >= recenti.length * 0.6)
      certo(
        'proteine-poche',
        44,
        14,
        'Proteine sotto l’obiettivo quasi ogni giorno',
        `In ${giu.length} giorni completi su ${recenti.length}, in media ${n(media(recenti.map(x => x.prot)))} g su ${n(p.proteine_g!)}.`,
      );
  }
  {
    // Tre giorni completi di fila lontani dall'obiettivo, dalla parte sbagliata rispetto a dove si vuole andare.
    const u = interi.slice(-3);
    const ob = u.map(x => obiettivo(a, x.g, adesso).energia ?? 0);
    const r = ritmo;
    if (u.length === 3 && u[0].g >= spostaGiorno(oggi, -5) && ob.every(Boolean)) {
      const d = u.map((x, i) => x.kcal / ob[i] - 1);
      if (r >= 0 && d.every(x => x < -0.2))
        certo(
          'sotto-tre',
          46,
          7,
          'Tre giorni completi sotto l’obiettivo',
          `In media ${k(-media(u.map((x, i) => x.kcal - ob[i])))} kcal in meno al giorno. Se hai segnato tutto, un pasto un po’ più grande basta a chiudere la differenza.`,
        );
      else if (r < 0 && d.every(x => x > 0.2))
        certo(
          'sopra-tre',
          46,
          7,
          'Tre giorni completi sopra l’obiettivo',
          `In media ${k(media(u.map((x, i) => x.kcal - ob[i])))} kcal in più al giorno. Il peso si decide sulle settimane, non su tre giorni.`,
        );
    }
  }
  const c42 = interi.filter(x => x.g >= spostaGiorno(oggi, -42));
  const fine = c42.filter(x => [0, 6].includes(dataDi(x.g).getDay())),
    sett = c42.filter(x => ![0, 6].includes(dataDi(x.g).getDay()));
  if (fine.length >= 3 && sett.length >= 4) {
    const f = media(fine.map(x => x.kcal)),
      s = media(sett.map(x => x.kcal));
    if (Math.abs(f / s - 1) >= 0.2)
      certo(
        'fine-settimana',
        28,
        28,
        `Nel fine settimana mangi ${f > s ? 'di più' : 'di meno'}`,
        `${k(f)} kcal al giorno contro ${k(s)} negli altri giorni. Contando sette giorni insieme, la media è ${k((f * 2 + s * 5) / 7)}.`,
      );
  }
  {
    const alc = sette.reduce(
        (s, g) =>
          s +
          a
            .pastiDel(g)
            .flatMap(x => x.d.voci)
            .reduce((t, v) => t + (valoreVoce(v, 'alcol_g') ?? 0), 0),
        0,
      ),
      tetto = p.sesso === 'f' ? 84 : 168;
    if (alc > tetto)
      certo(
        'alcol',
        42,
        14,
        'Alcol sopra le linee guida',
        `Circa ${n(alc / 12)} unità in sette giorni. Le linee guida italiane indicano al massimo ${tetto / 84} al giorno, e meno è meglio. Porta anche ${k(alc * 7)} kcal.`,
      );
  }
  const D = dieta(a, oggi);
  const ferro = D.mancano.find(m => m.k === 'ferro_mg');
  if (ferro && !D.vecchia) {
    // Caffè e tè entro un'ora dal pasto riducono l'assorbimento del ferro dei vegetali: conta solo se il ferro è già poco.
    const vicini = giorni.slice(-14).reduce((s, g) => {
      const q = bereDel(a, g).voci.filter(v => v.caffeina > 15);
      return (
        s +
        a
          .pastiDel(g)
          .filter(
            x =>
              ['pranzo', 'cena'].includes(x.d.momento) &&
              q.some(v => ore(v.ora) - ore(x.d.ora) >= 0 && ore(v.ora) - ore(x.d.ora) <= 1),
          ).length
      );
    }, 0);
    if (vicini >= 4)
      certo(
        'ferro-caffe',
        34,
        28,
        'Il caffè subito dopo i pasti',
        `Il ferro è sotto il riferimento, e in ${vicini} pasti il caffè è arrivato entro un’ora. Spostarlo di un’ora, o mettere un agrume nel pasto, aiuta ad assorbirne di più.`,
      );
  }
  {
    const d = usati.find(x => x.d.dubbio && x.volte >= 3 && x.d.fonte !== 'corretta');
    if (d)
      certo(
        `dubbio-${d.id}`,
        26,
        60,
        `${nomeCorto(d.d.nome)}: i valori non tornano`,
        `Le calorie non corrispondono ai macro, e l’hai già mangiato ${d.volte} volte. Con l’etichetta davanti si sistema una volta sola.`,
        { tipo: 'alimento', id: d.id },
      );
  }
  const pesi = a
    .tutte('peso')
    .map(x => x.d)
    .filter(x => x.giorno >= spostaGiorno(oggi, -35))
    .sort((x, y) => x.giorno.localeCompare(y.giorno));
  const t = (g: string) => dataDi(g).getTime() / 864e5;
  let pend: number | null = null;
  if (pesi.length >= 4 && t(pesi.at(-1)!.giorno) - t(pesi[0].giorno) >= 14) {
    const mx = media(pesi.map(x => t(x.giorno))),
      my = media(pesi.map(x => x.kg));
    pend =
      (pesi.reduce((s, x) => s + (t(x.giorno) - mx) * (x.kg - my), 0) /
        pesi.reduce((s, x) => s + (t(x.giorno) - mx) ** 2, 0)) *
      7;
    const v = ritmo;
    // A chi non deve scendere non si dice di mangiare meno.
    if (Math.abs(pend - v) >= 0.25 && !(pend > v && nonScende(p, ultimoPeso(a, oggi)?.kg, adesso))) {
      const seg = (x: number) => `${x > 0.02 ? '+' : x < -0.02 ? '−' : ''}${N1.format(Math.abs(x))}`;
      certo(
        'peso-rotta',
        52,
        14,
        `Il peso va a ${seg(pend)} kg a settimana`,
        `${v ? `Volevi ${seg(v)}` : 'Volevi tenerlo fermo'}. La differenza vale circa ${k(Math.abs(pend - v) * 1100)} kcal al giorno, ${pend > v ? 'in meno' : 'in più'}.`,
        { tipo: 'corpo' },
      );
    }
  } else if (interi.length >= 10 && ritmo !== 0 && !pesi.some(x => x.giorno > spostaGiorno(oggi, -14)))
    certo(
      'peso-manca',
      24,
      14,
      'Manca una pesata recente',
      'Hai segnato abbastanza pasti da ricavare quanto consumi davvero: serve solo il peso, una volta a settimana.',
      { tipo: 'peso' },
    );

  // ---- incerti: il numero c'è, il perché no ----
  const ora14 = interi.filter(x => x.g >= spostaGiorno(oggi, -14)),
    prima = interi.filter(x => x.g < spostaGiorno(oggi, -14)).slice(-14);
  if (ora14.length >= 4 && prima.length >= 4)
    for (const [q, nome, u] of [
      ['kcal', 'calorie', 'kcal'],
      ['prot', 'proteine', 'g'],
    ] as const) {
      const x = media(ora14.map(y => y[q])),
        y = media(prima.map(z => z[q]));
      if (Math.abs(x / y - 1) >= 0.2) {
        incerto(
          `cambio-${q}`,
          36,
          `Le ${nome} sono ${x > y ? 'salite' : 'scese'}`,
          `Da ${q === 'kcal' ? k(y) : n(y)} a ${q === 'kcal' ? k(x) : n(x)} ${u} al giorno nelle ultime due settimane. I numeri non dicono se è cambiato qualcosa o se segni in modo diverso.`,
          `Media ${nome} nei ${prima.length} giorni completi precedenti: ${n(y)} ${u}. Negli ultimi ${ora14.length} giorni completi: ${n(x)} ${u}.`,
          prima[0].g,
        );
        break;
      }
    }
  if (ora14.length >= 6) {
    const l = ora14.map(x => x.kcal),
      m = media(l),
      cv = Math.sqrt(media(l.map(x => (x - m) ** 2))) / m;
    if (cv >= 0.3)
      incerto(
        'altalena',
        32,
        'Giorni molto diversi fra loro',
        `Si va da ${k(Math.min(...l))} a ${k(Math.max(...l))} kcal. Può essere il tuo ritmo, oppure qualche giorno segnato a metà.`,
        `Calorie dei ${l.length} giorni completi recenti: ${ora14.map(x => `${x.g} ${n(x.kcal)}`).join(', ')}. Variabilità ${n(cv * 100)}%.`,
        ora14[0].g,
      );
  }
  {
    const c = consumo(a, oggi),
      f = consumoFormula(p, pesi.at(-1)?.kg);
    if (c.kcal && c.mangiato && f && Math.abs(c.kcal / f - 1) >= 0.18)
      incerto(
        'consumo-strano',
        38,
        `Il tuo consumo risulta ${c.kcal < f ? 'basso' : 'alto'}`,
        `Dai tuoi dati ${k(c.kcal)} kcal, dalla formula ${k(f)}. Può essere il metabolismo, il movimento o quello che non finisce nel diario.`,
        `Mangiato in media ${n(c.mangiato)} kcal in ${c.giorni} giorni completi, peso ${N1.format(c.ritmo!)} kg a settimana con ${c.pesate} pesate. Consumo ricavato ${n(c.kcal)}, formula ${n(f)}.`,
        spostaGiorno(oggi, -41),
      );
  }
  {
    const l = [oggi, ...sette]
      .map(g => ({ g, b: bandDi(a, g)?.battito_riposo }))
      .filter((x): x is { g: string; b: number } => x.b != null)
      .slice(0, 3);
    const s = abitudini(a, spostaGiorno(oggi, -7))?.riposo;
    if (l.length === 3 && s && l.every(x => x.b >= s + 5))
      incerto(
        'riposo-alto',
        41,
        'Battito a riposo più alto del solito',
        `${n(media(l.map(x => x.b)))} contro i tuoi ${n(s)}, da tre misure di fila. Sonno, alcol, caffeina, stress o un’influenza in arrivo danno lo stesso segno.`,
        `Battito a riposo: ${l.map(x => `${x.g} ${x.b}`).join(', ')}; di solito ${n(s)}. Caffeina negli stessi giorni: ${l.map(x => `${x.g} ${n(bereDel(a, x.g).caffeina)} mg`).join(', ')}.`,
        spostaGiorno(oggi, -14),
      );
  }
  for (const [i, c] of confronti(
    a,
    Array.from({ length: 60 }, (_, j) => spostaGiorno(oggi, j - 59)),
  ).entries())
    if (c.lati) {
      const [x, y] = c.lati;
      const d = x.v / y.v - 1;
      if (x.n + y.n >= 10 && Math.abs(d) >= 0.12) {
        const f = (z: number) => (c.u === 'ore' ? `${N1.format(z)} ore` : `${k(z)} kcal`);
        incerto(
          `insieme-${i}`,
          27,
          c.nome,
          `${x.dice}: ${f(x.v)}. ${y.dice}: ${f(y.v)}. Si muovono insieme, ma questo non dice che uno causa l’altro.`,
          `${c.nome} ${x.dice} (${x.n} giorni): ${f(x.v)}. ${y.dice} (${y.n} giorni): ${f(y.v)}.`,
          spostaGiorno(oggi, -59),
        );
      }
    }
  {
    const l = recenti
      .map(x => {
        const q = a.pastiDel(x.g),
          o = q.map(y => ore(y.d.ora)),
          v = q.map(y => somma(y.d.voci).valori.energia_kcal ?? 0);
        const buco = Math.max(0, ...o.slice(1).map((y, i) => y - o[i]));
        return { g: x.g, buco, grande: Math.max(...v) / x.kcal, ultima: o.at(-1)! };
      })
      .filter(x => x.buco >= 7 && x.grande >= 0.5);
    if (l.length >= 4 && l.length >= recenti.length * 0.5)
      incerto(
        'buco-lungo',
        33,
        'Tante ore vuote, poi un pasto grande',
        `In ${l.length} giorni su ${recenti.length} passano sette ore o più senza niente, e un pasto solo fa più di metà delle calorie. Può andarti bene così, o può essere fame arretrata.`,
        `Giorni: ${l.map(x => `${x.g} pausa ${N1.format(x.buco)} ore, pasto più grande ${n(x.grande * 100)}% delle calorie`).join('; ')}.`,
        spostaGiorno(oggi, -14),
      );
  }
  return out.sort((x, y) => y.peso - x.peso);
}

/** Con che cosa coprire le proteine che mancano: porzioni vere, dal più ricco, al massimo due cose. */
function proteine(a: Archivio, manca: number, casa: string[]): string[] {
  const p = a.profilo();
  const l: { nome: string; g: number; prot: number; punti: number }[] = [];
  for (const c of casa) {
    const s = suScaffale(c);
    if (!s || allergieIn(p, c).length) continue;
    const q = ((valoriDi(s).proteine_g ?? 0) * s.g) / 100;
    if (q >= 8) l.push({ nome: c.toLowerCase(), g: s.g, prot: q, punti: q + 12 });
  }
  for (const u of alimentiUsati(a)
    .filter(x => x.volte >= 2 && x.porzione)
    .slice(0, 40)) {
    const q = ((u.d.per100.proteine_g ?? 0) * u.porzione!) / 100,
      kc = ((u.d.per100.energia_kcal ?? 0) * u.porzione!) / 100;
    const nome = nomeCorto(u.d.nome); // Un salume ha proteine, ma porta soprattutto sale: non è il consiglio giusto.
    if (
      q < 10 ||
      kc / q > 16 ||
      gruppoDi(u.d.nome) === 'salumi' ||
      ((u.d.per100.sodio_mg ?? 0) * u.porzione!) / 100 > 700 ||
      allergieIn(p, u.d.nome, u.d.allergeni).length ||
      l.some(x => stessaCosa(x.nome, nome))
    )
      continue;
    l.push({ nome: nome.toLowerCase(), g: u.porzione!, prot: q, punti: q + Math.min(u.volte, 6) });
  }
  const out: typeof l = [];
  let r = manca;
  for (const x of l.sort((y, z) => z.punti - y.punti)) {
    if (out.length === 2 || r < 8) break;
    out.push(x);
    r -= x.prot;
  }
  return out.map(x => `${n(x.g)} g di ${x.nome} (${n(x.prot)} g)`);
}

/** Quelli da mostrare adesso: chi è già stato letto da poco aspetta. */
export function daMostrare(a: Archivio, l: Segnale[], oggi = giornoDi(new Date())): Segnale[] {
  const oggiLetto = a.tutte('visto').some(v => v.d.giorno === oggi);
  /* letto uno, per oggi bastano quelli urgenti */ return l.filter(s => {
    if (oggiLetto && s.peso < 60) return false;
    const v = a.prendi('visto', s.id)?.d.giorno;
    return !v || v <= spostaGiorno(oggi, -s.pausa);
  });
}

/** La domanda per il modello. Gli si danno i numeri che hanno fatto scattare la regola e gli si chiede di non fingere certezze. */
export const domandaSegnale = (s: Segnale) => `Nei miei dati una regola automatica ha notato questo: «${s.titolo}».
NUMERI: ${s.fatti}
La regola vede il numero ma non il motivo. Guarda il PERIODO DA LEGGERE e rispondi in "risposta", in massimo sei frasi: qual è la spiegazione più probabile secondo i miei giorni e quale sarebbe l'alternativa; quale cosa concreta potrei segnare o provare per distinguerle; un consiglio solo, piccolo, che vada bene in tutti e due i casi. Se il segnale sembra un effetto di giorni segnati male, dillo per primo. Non fare diagnosi: se una cosa andrebbe chiesta a un medico, dillo in poche parole. Non registrare niente e lascia "proposte" vuoto, a meno che il consiglio sia un cibo preciso.`;
