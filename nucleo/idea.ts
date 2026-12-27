// La spesa: Ciba mette insieme quello che sa di come mangi e ne fa un prompt, l'idea la dà un modello. Vale uguale per un provider e per una chat.
import { dataDi, giornoDi, somma, spostaGiorno, type Archivio } from './calcoli.ts';
import { obiettivo } from './corpo.ts';
import { tn } from './lingua.ts';
import { inCasa } from './dispensa.ts';
import { ALLERGENI, etaDi, nonScende } from './persona.ts';
import { avanzi, daSola } from './ripete.ts';
import { gruppoDi } from './scaffale.ts';
import { famiglia, soldi, spesa } from './spesa.ts';
import { MOMENTI, type Momento, type Voce } from './tipi.ts';

/** Quello che torna indietro: i giorni a parole e la lista da comprare. */
export interface PianoLetto {
  giorni: { nome: string; pasti: string[] }[];
  lista: { nome: string; grammi?: number; per?: string }[];
  nota?: string;
}
export interface Piatto {
  titolo: string;
  momenti: Map<Momento, number>;
  volte: number;
  ultima: string;
  kcal: number;
  proteine: number;
}
const FUORI = new Set(['condimenti', 'bevande']);
/** Stesso piatto anche se il titolo cambia: contano gli ingredienti, non i condimenti. */
const chiave = (titolo: string, voci: Voce[]) =>
  [...new Set(voci.filter(v => !FUORI.has(gruppoDi(v.nome))).map(v => famiglia(v.nome)))].sort().join('+') ||
  titolo.toLowerCase().trim();
/** I piatti degli ultimi novanta giorni segnati, dal più mangiato. Così tre mesi di diario stanno in poche righe. */
export function piatti(a: Archivio, oggi: string): Piatto[] {
  const l = a
    .tutte('pasto')
    .filter(p => p.d.giorno <= oggi && p.d.voci.length)
    .sort((x, y) => (y.d.giorno + y.d.ora).localeCompare(x.d.giorno + x.d.ora));
  const per = new Map<string, Piatto>();
  for (const { d } of l) {
    if (d.giorno < spostaGiorno(l[0].d.giorno, -90)) break;
    const k = chiave(d.titolo, d.voci);
    let p = per.get(k);
    if (!p) {
      const v = somma(d.voci).valori;
      p = {
        titolo: d.titolo,
        momenti: new Map(),
        volte: 0,
        ultima: d.giorno,
        kcal: v.energia_kcal ?? 0,
        proteine: v.proteine_g ?? 0,
      };
      per.set(k, p);
    }
    p.volte++;
    p.momenti.set(d.momento, (p.momenti.get(d.momento) ?? 0) + 1);
  }
  return [...per.values()].sort((x, y) => y.volte - x.volte || y.ultima.localeCompare(x.ultima));
}

const n = (x: number) => String(Math.round(x >= 10 ? x : x * 10) / (x >= 10 ? 1 : 10));
const quantiGiorni = (da: string, a: string) => Math.round((dataDi(a).getTime() - dataDi(da).getTime()) / 864e5);
const fa = (g: string, oggi: string) => {
  const q = quantiGiorni(g, oggi);
  return q <= 0 ? 'oggi' : q === 1 ? 'ieri' : `${q} giorni fa`;
};
const ESEMPIO =
  '{"ciba":2,"piano":[{"giorno":"lunedì","pasti":["Pranzo: pasta e ceci","Cena: frittata di zucchine e pane"]}],"lista":[{"nome":"ceci in scatola","grammi":480,"per":"pasta e ceci"}],"nota":"una o due frasi"}';

const SPORT = {
  forza: 'faccio sport di forza',
  resistenza: 'faccio sport di resistenza',
  misto: 'faccio sport di forza e di resistenza',
};

export interface Voglia {
  giorni: number;
  /** quello che ha scritto: per quanti, quanto vuole spendere, che cosa gli va */ testo?: string;
  /** i piatti dell'ultima volta, per non sentirsi ridire le stesse cose */ prima?: string[];
}
/** Come mangia, in poche righe. I pasti sono riassunti in piatti, i nutrienti in medie: mandare tutto il diario non direbbe di più. */
export function comeMangia(a: Archivio, adesso = new Date()): string {
  const oggi = giornoDi(adesso);
  const p = a.profilo();
  const s = spesa(a, adesso),
    d = s.dieta;
  const suoi = piatti(a, oggi);
  const parte = (l: Momento[], quanti: number) =>
    suoi
      .filter(x => l.some(m => x.momenti.has(m)))
      .slice(0, quanti)
      .map(
        x =>
          `- ${x.titolo}: ${x.volte === 1 ? 'una volta' : `${x.volte} volte`}, l'ultima ${fa(x.ultima, oggi)}, ${n(x.kcal)} kcal e ${n(x.proteine)} g di proteine`,
      )
      .join('\n');
  const grandi = parte(['pranzo', 'cena'], 24),
    piccoli = parte(['colazione', 'spuntino'], 8);
  const ieri = a
    .tutte('pasto')
    .filter(x => x.d.giorno > spostaGiorno(oggi, -4) && x.d.giorno <= oggi && !daSola(x.id))
    .sort((x, y) => (x.d.giorno + x.d.ora).localeCompare(y.d.giorno + y.d.ora))
    .map(x => x.d.titolo);
  const ob = obiettivo(a, oggi, adesso).base;
  const segnati = d.giorni.length;
  const fanno = MOMENTI.filter(
    m => segnati && d.giorni.filter(g => a.pastiDel(g).some(x => x.d.momento === m)).length >= segnati * 0.4,
  );
  const mai = d.gruppi
    .filter(g => !g.volte && !['salumi', 'pronti', 'dolci'].includes(g.k))
    .map(g => g.nome.toLowerCase());
  const euro = soldi(a, adesso);
  const av = avanzi(a, oggi);
  const daPrendere = a.tutte('lista').filter(x => !x.d.preso);
  const kg = a
    .tutte('peso')
    .map(x => x.d)
    .sort((x, y) => x.giorno.localeCompare(y.giorno))
    .at(-1)?.kg;
  return [
    `Chi sono: ${
      [
        p.sesso && (p.sesso === 'm' ? 'sono un uomo' : 'sono una donna'),
        etaDi(p, adesso) && `${etaDi(p, adesso)} anni`,
        p.sport && p.sport !== 'nessuno' && SPORT[p.sport],
        p.direzione,
        nonScende(p, kg, adesso)
          ? 'non sto cercando di dimagrire'
          : p.ritmo_kg
            ? p.ritmo_kg < 0
              ? 'voglio scendere di peso, piano'
              : 'voglio salire di peso, piano'
            : '',
      ]
        .filter(Boolean)
        .join(', ') || 'non detto'
    }`,
    p.allergie?.length &&
      `Allergie: ${ALLERGENI.filter(x => p.allergie!.includes(x.k))
        .map(x => x.nome.toLowerCase())
        .join(', ')}`,
    a.tutte('ricordo').length &&
      `Da sapere: ${a
        .tutte('ricordo')
        .map(x => x.d.testo)
        .join('; ')}`,
    (ob || p.proteine_g) &&
      `Al giorno punto a: ${[ob && `${n(ob)} kcal`, p.proteine_g && `${n(p.proteine_g)} g di proteine`].filter(Boolean).join(' e ')}`,
    d.energia && `In media mangio: ${n(d.energia.v)} kcal`,
    d.macro.length &&
      `Mi arrivano: ${d.macro.map(m => `${m.nome.toLowerCase()} ${m.max ? `${n(m.min!)}-${n(m.max)}` : n(m.v)} g su ${n(m.rif)}`).join(', ')}`,
    fanno.length && `Di solito segno: ${fanno.map(tn).join(', ')}`,
    d.mancano.length &&
      `Mi arriva poco: ${d.mancano
        .slice(0, 4)
        .map(m => m.nome.toLowerCase())
        .join(', ')}`,
    s.ripetuti.length &&
      `Mangio di continuo: ${s.ripetuti
        .slice(0, 6)
        .map(c => `${c.nome} (${c.giorni} giorni su ${segnati})`)
        .join(', ')}`,
    mai.length && segnati >= 5 && `Non mangio da un po': ${mai.join(', ')}`,
    grandi && `I miei pranzi e le mie cene:\n${grandi}`,
    piccoli && `Colazioni e spuntini:\n${piccoli}`,
    ieri.length && `Negli ultimi giorni: ${ieri.join('; ')}`,
    av.length && `Avanzi già pronti: ${av.map(x => `${x.d.titolo}, ${x.d.porzioni}`).join('; ')}`,
    s.casa.length &&
      `Forse in casa: ${s.casa.map(c => `${c.d.nome.toLowerCase()}${c.presto ? ' (da usare presto)' : c.dice === 'c’è' ? '' : ' (forse poco)'}`).join(', ')}`,
    daPrendere.length && `Già sulla lista: ${daPrendere.map(x => x.d.nome.toLowerCase()).join(', ')}`,
    euro && `Speso in cibo negli ultimi 30 giorni, per quello che ho segnato: ${n(euro.totale)} €`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function promptSpesa(a: Archivio, v: Voglia, dove: 'chat' | 'app', adesso = new Date()): string {
  const data = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).format(adesso);
  return [
    `Aiutami a decidere che cosa mangiare nei prossimi ${v.giorni} giorni e che cosa comprare. Oggi è ${data}. Più sotto trovi come mangio davvero, preso dal mio diario.`,
    v.testo?.trim() && `Questa volta: ${v.testo.trim()}`,
    `Usa il diario per capire i miei gusti, quanto cucino e quanto mangio, non per ridarmi la stessa settimana. Tieni qualche piatto che funziona, in altri cambia un pezzo, e aggiungi due o tre cose che non mangio mai ma che, da quello che vedi, dovrebbero piacermi. Se qualcosa mi arriva poco, fallo entrare nei piatti senza farne un discorso.

Ragiona sulla spesa intera, come chi la fa davvero: quello che si apre si finisce, quindi lo stesso ingrediente può tornare in due piatti diversi; prima si usa quello che c'è in casa; il fresco si mangia nei primi giorni. Roba da supermercato normale, di stagione, che si cucina in una sera qualunque.`,
    v.prima?.length && `L'ultima volta mi avevi proposto: ${v.prima.join('; ')}. Stavolta cambia.`,
    `IL MIO DIARIO\n${comeMangia(a, adesso)}`,
    dove === 'chat'
      ? `Scrivimi prima il piano giorno per giorno, breve, dicendo perché hai scelto le cose nuove. Poi, in fondo, lo stesso piano e la lista della spesa in un blocco così, che incollo nella mia app. I grammi sono quelli da comprare, in tutto:`
      : `Rispondi con un JSON così. I grammi sono quelli da comprare, in tutto; in "nota" di' perché hai scelto le cose nuove:`,
    dove === 'chat' ? `\`\`\`json\n${ESEMPIO}\n\`\`\`` : ESEMPIO,
    dove === 'chat' && 'Se poi ti chiedo di cambiare qualcosa, rimanda anche il blocco aggiornato.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
