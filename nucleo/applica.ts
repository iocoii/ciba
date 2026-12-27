import type { Alimento, Pasto, Riga, Voce } from './tipi.ts';
import type { Lettura, PastoLetto, VoceLetta } from './json.ts';
import { ACQUA, titoloDa } from './json.ts';
import type { Archivio } from './calcoli.ts';
import { consumo } from './corpo.ts';
import { impara } from './lingua.ts';
import { gemello } from './doppioni.ts';
import { compra, stessaCosa } from './dispensa.ts';
import { marginiDopo } from './margine.ts';
import { verifica, type Tabella } from './tabella.ts';
import { bevandaNota, giornoDi, nonTorna, nuovoId, oraDi } from './calcoli.ts';

export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'alimento';

export interface Meta {
  fonte: Pasto['fonte'];
  testo?: string;
  foto?: string[];
  adesso?: Date;
  domanda?: string;
  da?: string;
  /** id del messaggio: se lo stesso viene letto due volte, le righe sono le stesse e non raddoppiano */ seme?: string;
  /** per confrontare con la tabella ufficiale i valori stimati */ tabella?: Tabella;
}
/** Che cosa è stato salvato a metà: id e una riga che dice al modello che cosa manca. */
export interface Mancante {
  t: 'pasto' | 'sorso';
  id: string;
  nome: string;
  dice: string;
}
export interface Esito {
  mancanti: Mancante[];
  righe: Riga[];
  prima: Riga[];
  pasti: string[];
  nota?: string;
  /** lo scontrino c'era già: le sue righe sono state sostituite */ rifatto?: boolean;
}

/** Trasforma ciò che ha capito il cervello in righe del database. Non scrive: restituisce anche lo stato di prima, per annullare. */
export function applica(a: Archivio, l: Lettura, m: Meta): Esito {
  const adesso = m.adesso ?? new Date();
  const agg = Date.now();
  const nuove = new Map<string, Riga>();
  const prima = new Map<string, Riga>();
  const pasti: string[] = [];
  const mancanti: Mancante[] = [];
  const metti = (r: Riga) => {
    const k = `${r.t}/${r.id}`;
    const c = a.righe.get(k);
    if (!prima.has(k)) prima.set(k, c ?? ({ ...r, via: true } as Riga));
    // Un telefono con l'orologio avanti non deve rendere impossibile correggere.
    nuove.set(k, { ...r, agg: Math.max(agg, (c?.agg ?? 0) + 1) } as Riga);
  };
  let k = 0;
  const nuovo = () => (m.seme ? `${m.seme}-${k++}` : nuovoId());
  const alimento = (id: string): Alimento | undefined =>
    (nuove.get(`alimento/${id}`) as Riga<'alimento'> | undefined)?.d ?? a.prendi('alimento', id)?.d;

  const risolvi = (v: VoceLetta, salva = true): Voce => {
    const scritto = v.id && alimento(v.id) ? v.id : slug(v.nome);
    // «Mele» quando c'è già «Mela», o le stesse parole in un altro ordine: è lo stesso alimento.
    const id = alimento(scritto) ? scritto : (gemello(a, v.nome, v.per100) ?? scritto);
    const noto = alimento(id);
    const haValori = Object.keys(v.per100).length > 0;
    const esterno = m.fonte.tipo === 'json';
    // Una scheda corretta da te, o letta dall'etichetta, vale più della stima di chiunque: anche di quella incollata da una chat.
    const sicuro = !v.etichetta && (noto?.fonte === 'corretta' || noto?.fonte === 'etichetta');
    let d = noto;
    if (!noto || (haValori && v.etichetta && noto.fonte !== 'corretta')) {
      d = {
        nome: noto?.nome ?? v.nome,
        ...((v.it ?? noto?.it) ? { it: v.it ?? noto?.it } : {}),
        ...(v.bevanda || noto?.bevanda ? { bevanda: true } : {}),
        per100: haValori ? v.per100 : (noto?.per100 ?? {}),
        fonte: v.etichetta ? 'etichetta' : esterno ? 'json' : m.fonte.tipo === 'storico' ? 'catalogo' : 'stima',
      };
      if (v.stimati?.length) d.stimati = v.stimati.filter(k => d!.per100[k] != null);
      if (nonTorna(d.per100)) d.dubbio = true;
      if (haValori && m.tabella) d = verifica(m.tabella, d, v.en);
      if (d.it) impara(d.nome, d.it);
      if (salva && Object.keys(d.per100).length) metti({ t: 'alimento', id, agg, d });
    }
    return {
      nome: d!.nome,
      alimento: id,
      grammi: Math.round(v.grammi * 10) / 10,
      ...(v.min != null ? { min: v.min, max: v.max } : {}),
      come: v.come,
      ...(v.perche
        ? { perche: v.perche }
        : v.senzaPeso
          ? { perche: 'peso non indicato, vale la porzione intera' }
          : {}),
      ...(d!.bevanda || v.bevanda ? { bevanda: true } : {}),
      per100: esterno && haValori && !d!.tabella && !sicuro ? v.per100 : d!.per100,
    };
  };
  // I margini parlano dei valori scritti da chi ha stimato: se un alimento ha preso quelli della tabella o i tuoi, si spostano con loro.
  const conMargini = (p: Pick<PastoLetto, 'margini' | 'voci'>, voci: Voce[]) => {
    const suoi = p.voci.map((v, i) => ({
      ...voci[i],
      per100: Object.keys(v.per100).length ? v.per100 : voci[i].per100,
    }));
    const margini = marginiDopo(p.margini, suoi, voci);
    return margini ? { margini } : {};
  };
  const base = (p: PastoLetto, voci = p.voci.map(v => risolvi(v))): Pasto => ({
    giorno: p.giorno,
    ora: p.ora,
    momento: p.momento,
    titolo: p.titolo,
    voci,
    domanda: p.domanda ?? null,
    ...(p.margine ? { margine: p.margine } : {}),
    ...conMargini(p, voci),
    fonte: m.fonte,
    creato: agg,
  });

  const rimane = (id: string, d: Pasto, porzioni: number): Riga => ({
    t: 'avanzo',
    id,
    agg,
    d: { titolo: d.titolo, voci: d.voci, porzioni, giorno: d.giorno, dura: 4 },
  });
  // Lo stesso scontrino riletto prende il posto di quello di prima. Quello che era già finito resta finito.
  const scontrini = new Set(l.azioni.flatMap(z => (z.tipo === 'comprato' && z.scontrino ? [z.scontrino] : [])));
  const vecchie = scontrini.size ? a.tutte('dispensa').filter(r => r.d.scontrino && scontrini.has(r.d.scontrino)) : [];
  for (const r of vecchie) metti({ ...r, via: true });

  let fotoDaDare = m.foto ?? [];
  for (const z of l.azioni) {
    if (z.tipo === 'pasto') {
      const id = nuovo();
      const d = base(z.pasto);
      if (m.testo) d.testo = m.testo;
      if (fotoDaDare.length) {
        d.foto = fotoDaDare;
        fotoDaDare = [];
      }
      metti({ t: 'pasto', id, agg, d });
      if (z.pasto.avanzano) metti(rimane(id, d, z.pasto.avanzano));
      pasti.push(id);
      const vuote = d.voci.filter(
        (v, i) =>
          !Object.keys(v.per100).length || (z.pasto.voci[i].senzaPeso && !Object.keys(z.pasto.voci[i].per100).length),
      );
      if (vuote.length) mancanti.push({ t: 'pasto', id, nome: d.titolo, dice: vuote.map(v => v.nome).join(', ') });
    } else if (z.tipo === 'correggi') {
      const c = a.prendi('pasto', z.id);
      if (!c) continue;
      const d: Pasto = { ...c.d };
      const p = z.pasto;
      if (p.titolo) d.titolo = p.titolo;
      if (p.giorno && p.ora && p.momento) {
        d.giorno = p.giorno;
        d.ora = p.ora;
        d.momento = p.momento;
      }
      if (p.voci) {
        d.voci = p.voci.map(v => risolvi(v));
        d.domanda = p.domanda ?? null;
        // Il margine di prima parlava di un altro piatto.
        if (p.margine) d.margine = p.margine;
        else delete d.margine;
        delete d.margini;
        Object.assign(d, conMargini({ margini: p.margini, voci: p.voci }, d.voci));
      }
      if (fotoDaDare.length) {
        d.foto = [...(d.foto ?? []), ...fotoDaDare];
        fotoDaDare = [];
      }
      metti({ t: 'pasto', id: z.id, agg, d });
      if (p.avanzano != null) metti(rimane(z.id, d, p.avanzano));
      pasti.push(z.id);
    } else if (z.tipo === 'elimina') {
      const c = a.prendi('pasto', z.id);
      if (c) metti({ ...c, via: true });
    } else if (z.tipo === 'peso') metti({ t: 'peso', id: z.giorno, agg, d: { giorno: z.giorno, kg: z.kg } });
    else if (z.tipo === 'bere') {
      const noto = bevandaNota(a, z.nome);
      const ml = z.ml ?? noto?.ml ?? 0;
      const c =
        z.caffeina_mg ??
        (ACQUA.test(z.nome) ? 0 : noto?.ml ? ((noto.caffeina_mg ?? 0) / noto.ml) * (ml || noto.ml) : undefined);
      const id = nuovo();
      metti({
        t: 'sorso',
        id,
        agg,
        d: { giorno: z.giorno, ora: z.ora, nome: z.nome, ml, ...(c != null ? { caffeina_mg: Math.round(c) } : {}) },
      });
      if (!ml || c == null)
        mancanti.push({
          t: 'sorso',
          id,
          nome: z.nome,
          dice: [!ml && 'quanti ml', c == null && 'la caffeina'].filter(Boolean).join(' e '),
        });
    } else if (z.tipo === 'correggi_bere') {
      const c = a.prendi('sorso', z.id);
      if (c)
        metti({
          ...c,
          d: {
            ...c.d,
            ...(z.ml ? { ml: z.ml } : {}),
            ...(z.caffeina_mg != null ? { caffeina_mg: Math.round(z.caffeina_mg) } : {}),
          },
        });
    } else if (z.tipo === 'attivita') {
      const { tipo: _, ...d } = z;
      metti({ t: 'attivita', id: nuovo(), agg, d });
    } else if (z.tipo === 'obiettivo')
      metti({
        t: 'profilo',
        id: 'io',
        agg,
        d: { ...a.profilo(), ...z.valori, ...(z.valori.energia_kcal ? { obiettivo_fisso: true } : {}) },
      });
    else if (z.tipo === 'giorno_completo') metti({ t: 'giorno', id: z.giorno, agg, d: { completo: z.completo } });
    else if (z.tipo === 'comprato')
      metti({
        t: 'dispensa',
        id: nuovo(),
        agg,
        d: {
          ...compra(z.nome, z.giorno, z.ora, z),
          ...(vecchie.some(r => r.d.finito && r.d.scontrino === z.scontrino && stessaCosa(r.d.nome, z.nome))
            ? { finito: true }
            : {}),
        },
      });
    else if (z.tipo === 'margine') {
      const c = consumo(a, giornoDi(adesso)).kcal;
      // Un margine che non contiene il numero a cui si riferisce non è un margine.
      if (c && z.min <= c && z.max >= c)
        metti({
          t: 'margine',
          id: 'consumo',
          agg,
          d: {
            giorno: giornoDi(adesso),
            per: Math.round(c),
            min: Math.round(z.min),
            max: Math.round(z.max),
            ...(z.perche ? { perche: z.perche } : {}),
          },
        });
    } else if (z.tipo === 'finito') {
      for (const c of a.tutte('dispensa'))
        if (!c.d.finito && (stessaCosa(c.d.nome, z.nome) || stessaCosa(z.nome, c.d.nome)))
          metti({ ...c, d: { ...c.d, finito: true } });
    } else if (z.tipo === 'ricorda' && !a.tutte('ricordo').some(x => x.d.testo.toLowerCase() === z.testo.toLowerCase()))
      metti({ t: 'ricordo', id: nuovoId(), agg, d: { testo: z.testo } });
  }
  let nota: string | undefined;
  if (l.risposta || l.proposte.length) {
    nota = nuovo();
    metti({
      t: 'nota',
      id: nota,
      agg,
      d: {
        giorno: giornoDi(adesso),
        ora: oraDi(adesso),
        domanda: m.domanda ?? m.testo ?? '',
        risposta: l.risposta ?? '',
        proposte: l.proposte.map(p => ({
          titolo: p.titolo || titoloDa(p.voci),
          perche: p.perche,
          ...(p.margine ? { margine: p.margine } : {}),
          ...(p.margini ? { margini: p.margini } : {}),
          voci: p.voci.map(v => risolvi(v, false)),
        })),
      },
    });
  }
  return {
    righe: [...nuove.values()],
    prima: [...prima.values()],
    pasti,
    nota,
    mancanti,
    ...(vecchie.length ? { rifatto: true } : {}),
  };
}

/** Le righe da scrivere per tornare a com'era: stesso contenuto di prima, ma più recente. */
export const annulla = (e: Esito): Riga[] =>
  e.prima.map(
    p =>
      ({
        ...p,
        agg: Math.max(Date.now(), ...e.righe.filter(r => r.t === p.t && r.id === p.id).map(r => r.agg + 1)),
      }) as Riga,
  );

/** true se di un pasto c'è solo il nome dei cibi, senza un peso né un valore: non c'è ancora niente da salvare, ci pensa il modello. */
export const senzaValori = (l: Lettura, a: Archivio) =>
  l.azioni.some(
    z =>
      z.tipo === 'pasto' &&
      z.pasto.voci.every(
        v => v.senzaPeso && !Object.keys(v.per100).length && !a.prendi('alimento', v.id ?? slug(v.nome)),
      ),
  );
