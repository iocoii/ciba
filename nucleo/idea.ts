// Che cosa comprare: Ciba mette insieme quello che consumi, quello che compri e quello che hai in casa, e ne fa un prompt.
// La lista la pensa un modello. Vale uguale per un provider e per una chat. Non è un menù e non è una dieta: a cucinare ci pensa chi compra.
import { dataDi, giornoDi, spostaGiorno, type Archivio } from './calcoli.ts';
import { comeComprato, inCasa, stessaCosa } from './dispensa.ts';
import { daRicomprare } from './lista.ts';
import { ALLERGENI } from './persona.ts';
import { avanzi } from './ripete.ts';
import { gruppoDi } from './scaffale.ts';
import { dieta, famiglia, nomeCorto, soldi } from './spesa.ts';
import type { Voce } from './tipi.ts';

/** La lista che torna indietro. */
export interface Pensata {
  cose: { nome: string; grammi?: number; perche?: string; /** in euro, a occhio */ prezzo?: number }[];
  nota?: string;
}
const FUORI = new Set(['condimenti', 'bevande']);
/** Stesso piatto anche se il titolo cambia: contano gli ingredienti, non i condimenti. */
const chiave = (titolo: string, voci: Voce[]) =>
  [...new Set(voci.filter(v => !FUORI.has(gruppoDi(v.nome))).map(v => famiglia(v.nome)))].sort().join('+') ||
  titolo.toLowerCase().trim();
const pastiFino = (a: Archivio, oggi: string) =>
  a
    .tutte('pasto')
    .filter(p => p.d.giorno <= oggi && p.d.voci.length)
    .sort((x, y) => (y.d.giorno + y.d.ora).localeCompare(x.d.giorno + x.d.ora));

/** I piatti degli ultimi novanta giorni segnati, dal più mangiato: dicono che cosa sa cucinare. */
export function piatti(a: Archivio, oggi: string): { titolo: string; volte: number }[] {
  const l = pastiFino(a, oggi);
  const per = new Map<string, { titolo: string; volte: number }>();
  for (const { d } of l) {
    if (d.giorno < spostaGiorno(l[0].d.giorno, -90)) break;
    const k = chiave(d.titolo, d.voci);
    const p = per.get(k);
    if (p) p.volte++;
    else per.set(k, { titolo: d.titolo, volte: 1 });
  }
  return [...per.values()].sort((x, y) => y.volte - x.volte);
}
/** Quanto se ne va in una settimana, pesato come si compra: la pasta secca, la carne cruda. */
export function consumi(a: Archivio, oggi: string): { nome: string; grammi: number; giorni: number }[] {
  const l = pastiFino(a, oggi);
  if (!l.length) return [];
  const giorni = [...new Set(l.map(p => p.d.giorno))].slice(0, 28);
  const per = new Map<string, { nome: string; g: number; quando: Set<string> }>();
  for (const { d } of l) {
    if (d.giorno < giorni.at(-1)!) break;
    for (const v of d.voci) {
      const k = famiglia(v.nome);
      const c = per.get(k) ?? { nome: nomeCorto(v.nome).toLowerCase(), g: 0, quando: new Set() };
      c.g += comeComprato(v.nome, v.grammi);
      c.quando.add(d.giorno);
      per.set(k, c);
    }
  }
  return [...per.values()]
    .map(c => ({ nome: c.nome, grammi: (c.g / giorni.length) * 7, giorni: c.quando.size }))
    .filter(c => !/^acqua\b/.test(c.nome))
    .sort((x, y) => y.giorni - x.giorni || y.grammi - x.grammi);
}
/** Quello che ha comprato negli ultimi due mesi: ogni quanto, a quanto, e dove. */
export function acquisti(a: Archivio, oggi: string) {
  const l: { nome: string; giorni: Set<string>; ultimo: string; prezzo?: number; grammi?: number; negozio?: string }[] =
    [];
  for (const { d } of a.tutte('dispensa').sort((x, y) => y.d.giorno.localeCompare(x.d.giorno))) {
    if (d.giorno > oggi || d.giorno < spostaGiorno(oggi, -60)) continue;
    const c = l.find(x => stessaCosa(x.nome, d.nome));
    if (c) {
      c.giorni.add(d.giorno);
      if (c.prezzo == null && d.prezzo) Object.assign(c, { prezzo: d.prezzo, grammi: d.circa ? undefined : d.grammi });
    } else
      l.push({
        nome: d.nome,
        giorni: new Set([d.giorno]),
        ultimo: d.giorno,
        ...(d.prezzo ? { prezzo: d.prezzo, grammi: d.circa ? undefined : d.grammi } : {}),
        negozio: d.negozio,
      });
  }
  return l.sort((x, y) => y.giorni.size - x.giorni.size || y.ultimo.localeCompare(x.ultimo));
}

const n = (x: number) => String(x >= 100 ? Math.round(x / 10) * 10 : Math.round(x));
const euro = (x: number) => x.toFixed(2);
const fa = (g: string, oggi: string) => {
  const q = Math.round((dataDi(oggi).getTime() - dataDi(g).getTime()) / 864e5);
  return q <= 0 ? 'oggi' : q === 1 ? 'ieri' : `${q} giorni fa`;
};
const ESEMPIO =
  '{"ciba":2,"da_comprare":[{"nome":"uova","grammi":360,"prezzo":2.2,"perche":"le stai finendo"},{"nome":"finocchi","grammi":600,"prezzo":1.8,"perche":"di stagione, crudi o in padella"}],"nota":"una o due frasi"}';

export interface Voglia {
  giorni: number;
  /** quello che ha scritto: per quanti, quanto vuole spendere, che cosa gli va */ testo?: string;
}
/** Che cosa consuma, che cosa compra e che cosa ha: il diario riassunto per chi deve fare la spesa. */
export function perLaSpesa(a: Archivio, adesso = new Date()): string {
  const oggi = giornoDi(adesso);
  const p = a.profilo();
  const d = dieta(a, oggi);
  const c = consumi(a, oggi);
  const comprati = acquisti(a, oggi);
  const casa = inCasa(a, adesso);
  const negozi = [...new Set(comprati.map(x => x.negozio).filter(Boolean))].slice(0, 3);
  const finiti = daRicomprare(a, adesso);
  const suoi = piatti(a, oggi).slice(0, 14);
  const av = avanzi(a, oggi);
  const daPrendere = a.tutte('lista').filter(x => !x.d.preso);
  const spesi = soldi(a, adesso);
  return [
    p.allergie?.length &&
      `Allergie: ${ALLERGENI.filter(x => p.allergie!.includes(x.k))
        .map(x => x.nome.toLowerCase())
        .join(', ')}`,
    p.gravidanza && 'Sono incinta o allatto.',
    a.tutte('ricordo').length &&
      `Da sapere: ${a
        .tutte('ricordo')
        .map(x => x.d.testo)
        .join('; ')}`,
    c.length &&
      `Quanto consumo in una settimana, da crudo:\n${c
        .slice(0, 28)
        .map(x => `- ${x.nome}: ${n(x.grammi)} g`)
        .join('\n')}`,
    suoi.length && `Quello che cucino di solito: ${suoi.map(x => x.titolo).join('; ')}`,
    comprati.length &&
      `Quello che ho comprato negli ultimi due mesi:\n${comprati
        .slice(0, 28)
        .map(
          x =>
            `- ${x.nome.toLowerCase()}, ${x.giorni.size === 1 ? 'una volta' : `${x.giorni.size} volte`}, l'ultima ${fa(x.ultimo, oggi)}${x.prezzo ? `, ${euro(x.prezzo)} €${x.grammi ? ` per ${x.grammi} g` : ''}` : ''}`,
        )
        .join('\n')}`,
    negozi.length && `Dove: ${negozi.join(', ')}`,
    spesi && `Speso negli ultimi 30 giorni, per quello che ho segnato: ${euro(spesi.totale)} €`,
    casa.length &&
      `Forse in casa: ${casa.map(x => `${x.d.nome.toLowerCase()}${x.presto ? ' (da usare presto)' : x.dice === 'c’è' ? '' : ' (forse poco)'}`).join(', ')}`,
    finiti.length && `Probabilmente finiti: ${finiti.map(x => x.nome.toLowerCase()).join(', ')}`,
    av.length && `Avanzi già pronti: ${av.map(x => `${x.d.titolo}, ${x.d.porzioni}`).join('; ')}`,
    daPrendere.length && `Già sulla lista: ${daPrendere.map(x => x.d.nome.toLowerCase()).join(', ')}`,
    d.mancano.length &&
      `Mi arriva poco: ${d.mancano
        .slice(0, 3)
        .map(m => m.nome.toLowerCase())
        .join(', ')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function promptSpesa(a: Archivio, v: Voglia, dove: 'chat' | 'app', adesso = new Date()): string {
  const data = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).format(adesso);
  const mio = perLaSpesa(a, adesso);
  return [
    `Devo fare la spesa per i prossimi ${v.giorni} giorni: dimmi che cosa comprare e quanto. Oggi è ${data}.`,
    v.testo?.trim() && `Questa volta: ${v.testo.trim()}`,
    `Non mi serve un menù: che cosa cucinare lo decido io ogni sera. Mi serve tornare a casa con le cose giuste, e non buttare niente.

Parti da quello che consumo e che sta finendo, contando quello che ho già. Poi pensa a come sta insieme: ingredienti che vanno bene in più modi, il fresco che basta per i primi giorni e qualcosa che dura per gli ultimi. Le quantità sono quelle delle confezioni che si trovano davvero. Dove compro sempre la stessa cosa proponimi ogni tanto un cambio, una verdura di stagione o un altro legume, e mettici una o due cose nuove che, da quello che cucino, saprei usare. Se una cosa costa meno e fa lo stesso lavoro, dimmelo.`,
    mio && `QUELLO CHE SO DELLA MIA CUCINA\n${mio}`,
    dove === 'chat'
      ? `Scrivimi la lista divisa per reparto, con due parole sul perché dove non è ovvio e quanto spendo più o meno. In fondo rimettila in un blocco così, che incollo nella mia app. I grammi e il prezzo sono di tutto quello che compro di quella cosa:`
      : `Rispondi con un JSON così. I grammi e il prezzo sono di tutto quello che compro di quella cosa; "perche" sono poche parole, solo dove non è ovvio:`,
    dove === 'chat' ? `\`\`\`json\n${ESEMPIO}\n\`\`\`` : ESEMPIO,
    dove === 'chat' && 'Se poi ti chiedo di cambiare qualcosa, rimanda anche il blocco aggiornato.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
