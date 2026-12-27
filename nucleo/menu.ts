// La spesa che si scrive da sola: i prossimi giorni composti con piatti che hai già mangiato, e da lì gli ingredienti da comprare.
// Nessun catalogo e nessun modello. Il diario sa già che cosa ti piace, che cosa sai cucinare e quanto ne mangi:
// resta da scegliere la combinazione, che è un conto. A parità di diario il risultato è sempre lo stesso.
import { alimentiUsati, dataDi, giornoDi, somma, spostaGiorno, type Archivio } from './calcoli.ts';
import { completo, obiettivo } from './corpo.ts';
import { comeComprato, inCasa, stessaCosa } from './dispensa.ts';
import { allergieIn } from './persona.ts';
import { macroDi } from './piano.ts';
import { gruppoDi } from './scaffale.ts';
import { famiglia, nomeCorto, vietato } from './spesa.ts';
import { MOMENTI, type Momento, type Voce } from './tipi.ts';

export interface Piatto {
  k: string;
  titolo: string;
  voci: Voce[];
  /** quante volte è nel diario */ volte: number;
  ultima: string;
  momenti: Set<Momento>;
  kcal: number;
  proteine: number;
  fibra: number;
}
export interface Posto {
  m: Momento;
  k: string;
}
export interface Scelte {
  /** i piatti già decisi, da non toccare */ tieni?: Posto[];
  /** quelli da non usare questa volta */ salta?: string[];
}
export interface DaPrendere {
  nome: string;
  grammi: number;
  /** i piatti per cui serve */ per: string[];
}
export interface Menu {
  giorni: number;
  posti: Posto[];
  piatti: { p: Piatto; m: Momento; volte: number }[];
  compra: DaPrendere[];
  /** ce n'è forse abbastanza */ casa: string[];
  /** olio, sale, sughi: di solito ci sono già */ base: string[];
  /** al giorno; assente se il diario non copre la giornata intera */ medie?: {
    kcal: number;
    proteine: number;
    fibra: number;
  };
  rif: { kcal?: number; proteine?: number; fibra: number };
  /** quello che neanche i tuoi piatti migliori coprono, e il tuo cibo che ne porta di più */ manca?: {
    k: 'proteine_g' | 'fibra_g';
    v: number;
    rif: number;
    cibo?: { nome: string; grammi: number; q: number };
  };
}
const FUORI = new Set(['condimenti', 'bevande']);
/** Stesso piatto anche se il titolo cambia: contano gli ingredienti, non i condimenti. */
export function chiavePiatto(titolo: string, voci: Voce[]): string {
  const l = [...new Set(voci.filter(v => !FUORI.has(gruppoDi(v.nome))).map(v => famiglia(v.nome)))].sort();
  return l.join('+') || titolo.toLowerCase().trim();
}

/** I tuoi piatti, dagli ultimi novanta giorni segnati. Di ognuno vale l'ultima versione, con le sue porzioni. */
export function repertorio(a: Archivio, adesso = new Date()): Piatto[] {
  const oggi = giornoDi(adesso);
  const pasti = a
    .tutte('pasto')
    .filter(p => p.d.giorno <= oggi && p.d.voci.length)
    .sort((x, y) => (y.d.giorno + y.d.ora).localeCompare(x.d.giorno + x.d.ora));
  if (!pasti.length) return [];
  const da = spostaGiorno(pasti[0].d.giorno, -90);
  const chi = a.profilo();
  const per = new Map<string, Piatto>();
  for (const { d } of pasti) {
    if (d.giorno < da) break;
    const k = chiavePiatto(d.titolo, d.voci);
    const gia = per.get(k);
    if (gia) {
      gia.volte++;
      gia.momenti.add(d.momento);
      continue;
    }
    const v = somma(d.voci).valori;
    // Solo un caffè, o un pasto senza valori, non è un piatto.
    if (!v.energia_kcal || v.energia_kcal < 40 || d.voci.every(x => FUORI.has(gruppoDi(x.nome)))) continue;
    per.set(k, {
      k,
      titolo: d.titolo,
      voci: d.voci,
      volte: 1,
      ultima: d.giorno,
      momenti: new Set([d.momento]),
      kcal: v.energia_kcal,
      proteine: v.proteine_g ?? 0,
      fibra: v.fibra_g ?? 0,
    });
  }
  return [...per.values()].filter(
    p =>
      !a.prendi('scarto', `piatto-${p.k}`) &&
      !p.voci.some(
        v => vietato(a, v.nome) || allergieIn(chi, v.nome, a.prendi('alimento', v.alimento)?.d.allergeni).length,
      ),
  );
}

const PRIMI = 36;
/** Quanti piatti diversi di pranzo e cena servono perché la proposta non sia un'eco. */
export const SERVONO = 3;
export const pronti = (l: Piatto[]) => l.filter(p => p.momenti.has('pranzo') || p.momenti.has('cena')).length;

const inTavola = (nome: string) => {
  const n = nomeCorto(nome);
  return n.charAt(0).toUpperCase() + n.slice(1);
};
/** Per eccesso, a scatti che si trovano: 287 g diventano 300. */
const tondo = (x: number, g = Math.round(x)) =>
  g >= 100 ? Math.ceil(g / 50) * 50 : Math.max(10, Math.ceil(g / 10) * 10);

export function menu(a: Archivio, adesso = new Date(), giorni = 5, scelte: Scelte = {}): Menu | null {
  const tutti = repertorio(a, adesso);
  if (pronti(tutti) < SERVONO) return null;
  const oggi = giornoDi(adesso);
  const salta = new Set(scelte.salta ?? []);
  const per = new Map(tutti.map(p => [p.k, p]));
  // Quanti pasti di ogni tipo: quelli che fai davvero, contati sui giorni completi se ce ne sono abbastanza.
  const segnati = [
    ...new Set(
      a
        .tutte('pasto')
        .map(p => p.d.giorno)
        .filter(g => g <= oggi),
    ),
  ]
    .sort()
    .slice(-28);
  const interi = segnati.filter(g => completo(a, g).si);
  const conta = interi.length >= 3 ? interi : segnati;
  const quanti = new Map(
    MOMENTI.map(m => [
      m,
      Math.round((conta.filter(g => a.pastiDel(g).some(p => p.d.momento === m)).length / conta.length) * giorni),
    ]),
  );
  const pieno = quanti.get('pranzo')! >= giorni * 0.7 && quanti.get('cena')! >= giorni * 0.7;

  const p = a.profilo();
  const energia = obiettivo(a, oggi, adesso).base ?? undefined;
  const fibra = macroDi(p, energia).fibra ?? 25;
  const rif = { kcal: energia, proteine: p.proteine_g, fibra };
  const casa = inCasa(a, adesso).filter(c => c.certo >= 0.32);
  const scade = new Map(
    tutti.map(x => [
      x.k,
      x.voci.filter(v => casa.some(c => c.presto && stessaCosa(c.d.nome, v.nome))).length * 0.09 +
        x.voci.filter(v => casa.some(c => !c.presto && stessaCosa(c.d.nome, v.nome))).length * 0.02,
    ]),
  );
  const liberi = tutti.filter(x => !salta.has(x.k));
  const noto = (x: Piatto) => x.volte + (x.ultima > spostaGiorno(oggi, -21) ? 1 : 0);
  const scelta = (m: Momento): Piatto[] => {
    const suoi = liberi.filter(x => x.momenti.has(m));
    const l =
      (m === 'pranzo' || m === 'cena') && suoi.length < SERVONO
        ? liberi.filter(x => x.momenti.has('pranzo') || x.momenti.has('cena'))
        : suoi;
    return l.sort((x, y) => noto(y) - noto(x) || x.k.localeCompare(y.k)).slice(0, PRIMI);
  };
  const da = new Map(MOMENTI.map(m => [m, scelta(m)]));

  // Si parte dai piatti più soliti, poi si cambia un posto alla volta finché cambiare non migliora più niente.
  const fissi: Posto[] = [];
  const posti: Posto[] = MOMENTI.flatMap(m => {
    const n = quanti.get(m)!;
    const gia = (scelte.tieni ?? []).filter(x => x.m === m && per.has(x.k) && !salta.has(x.k)).slice(0, n);
    fissi.push(...gia);
    const l = da.get(m)!;
    return l.length ? Array.from({ length: n - gia.length }, (_, i) => ({ m, k: l[i % l.length].k })) : [];
  });
  const vale = (l: Posto[]): number => {
    let kcal = 0,
      prot = 0,
      fib = 0,
      s = 0;
    const volte = new Map<string, number>();
    for (const x of l) {
      const d = per.get(x.k)!;
      kcal += d.kcal;
      prot += d.proteine;
      fib += d.fibra;
      s += Math.min(0.1, Math.log(1 + d.volte) * 0.03) + scade.get(d.k)!;
      if (d.ultima >= spostaGiorno(oggi, -1)) s -= 0.04;
      const grande = x.m === 'pranzo' || x.m === 'cena';
      const n = volte.get(x.k) ?? 0;
      // Due volte lo stesso piatto è comodo, tre stancano. A colazione no.
      s -= grande ? n * n * 0.12 : n * 0.012;
      volte.set(x.k, n + 1);
    }
    if (!kcal) return s;
    // Proteine e fibra a parità di calorie: vale anche per chi segna solo una parte della giornata.
    const r = energia ?? kcal / giorni;
    const manca = (q: number, giusto?: number) => (giusto ? Math.max(0, 1 - ((q / kcal) * r) / giusto) : 0);
    s -= giorni * (1.5 * manca(prot, p.proteine_g) + 1.1 * manca(fib, fibra));
    if (pieno && energia) s -= giorni * 1.6 * Math.abs(kcal / giorni / energia - 1);
    return s;
  };
  let bene = vale([...fissi, ...posti]);
  for (let giro = 0; giro < 8; giro++) {
    let mosso = false;
    for (const x of posti)
      for (const d of da.get(x.m)!) {
        if (d.k === x.k) continue;
        const prima = x.k;
        x.k = d.k;
        const v = vale([...fissi, ...posti]);
        if (v > bene + 1e-9) {
          bene = v;
          mosso = true;
        } else x.k = prima;
      }
    if (!mosso) break;
  }
  const ordine = [...fissi, ...posti].sort((x, y) => MOMENTI.indexOf(x.m) - MOMENTI.indexOf(y.m));
  if (!ordine.length) return null;
  const piatti: Menu['piatti'] = [];
  for (const x of ordine) {
    const c = piatti.find(y => y.p.k === x.k && y.m === x.m);
    if (c) c.volte++;
    else piatti.push({ p: per.get(x.k)!, m: x.m, volte: 1 });
  }

  // Dai piatti agli ingredienti, pesati come si comprano.
  const serve: DaPrendere[] = [];
  const base: string[] = [];
  for (const { p: d, volte } of piatti)
    for (const v of d.voci) {
      const g = gruppoDi(v.nome);
      if (g === 'bevande') continue;
      if (g === 'condimenti') {
        if (!base.some(b => stessaCosa(b, v.nome))) base.push(inTavola(v.nome));
        continue;
      }
      const q = comeComprato(v.nome, v.grammi) * volte;
      const c = serve.find(y => stessaCosa(y.nome, v.nome));
      if (c) {
        c.grammi += q;
        if (!c.per.includes(d.titolo)) c.per.push(d.titolo);
      } else serve.push({ nome: inTavola(v.nome), grammi: q, per: [d.titolo] });
    }
  const gia: string[] = [];
  const compra = serve.flatMap(x => {
    const c = casa
      .filter(y => stessaCosa(y.d.nome, x.nome))
      .reduce((s, y) => s + Math.max(0, (y.d.grammi ?? 300) - y.mangiati), 0);
    if (c >= x.grammi * 0.9) {
      gia.push(x.nome);
      return [];
    }
    return [{ ...x, grammi: tondo(x.grammi - c) }];
  });

  const tot = ordine.reduce(
    (s, x) => {
      const d = per.get(x.k)!;
      return { kcal: s.kcal + d.kcal, proteine: s.proteine + d.proteine, fibra: s.fibra + d.fibra };
    },
    { kcal: 0, proteine: 0, fibra: 0 },
  );
  const medie = pieno
    ? { kcal: tot.kcal / giorni, proteine: tot.proteine / giorni, fibra: tot.fibra / giorni }
    : undefined;
  return {
    giorni,
    posti: ordine,
    piatti,
    compra,
    casa: gia,
    base,
    rif,
    ...(medie ? { medie, ...buco(a, medie, rif) } : {}),
  };
}

/** Solo proteine e fibra: sono le due cose che una stima regge. Il cibo che le porta si cerca fra i tuoi, non in un elenco. */
function buco(a: Archivio, medie: NonNullable<Menu['medie']>, rif: Menu['rif']): Pick<Menu, 'manca'> {
  const chi = a.profilo();
  const l = [
    { k: 'proteine_g' as const, v: medie.proteine, rif: rif.proteine ?? 0, minimo: 10 },
    { k: 'fibra_g' as const, v: medie.fibra, rif: rif.fibra, minimo: 3 },
  ]
    .filter(x => x.rif && x.v < x.rif * 0.85)
    .sort((x, y) => x.v / x.rif - y.v / y.rif);
  if (!l.length) return {};
  const { minimo, ...m } = l[0];
  const cibo = alimentiUsati(a)
    .filter(
      x =>
        x.volte > 0 &&
        x.porzione &&
        !FUORI.has(gruppoDi(x.d.nome)) &&
        !vietato(a, x.d.nome) &&
        !allergieIn(chi, x.d.nome, x.d.allergeni).length,
    )
    .map(x => ({
      nome: inTavola(x.d.nome),
      grammi: x.porzione!,
      q: ((x.d.per100[m.k] ?? 0) * x.porzione!) / 100,
      // Conta quanto ne porta, ma a parità vince chi lo fa con meno calorie.
      peso:
        ((x.d.per100[m.k] ?? 0) * x.porzione!) /
        100 /
        Math.sqrt(150 + ((x.d.per100.energia_kcal ?? 0) * x.porzione!) / 100),
    }))
    .filter(x => x.q >= minimo)
    .sort((x, y) => y.peso - x.peso)[0];
  return { manca: { ...m, ...(cibo ? { cibo: { nome: cibo.nome, grammi: cibo.grammi, q: cibo.q } } : {}) } };
}
/** Le scelte fatte a mano valgono pochi giorni: poi il diario è cambiato e si ricomincia. */
export const ancoraBuone = (dal: string, oggi: string) =>
  Math.round((dataDi(oggi).getTime() - dataDi(dal).getTime()) / 864e5) <= 3 && dal <= oggi;
