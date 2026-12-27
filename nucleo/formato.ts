// Il formato che Ciba accetta, scritto in un posto solo: da qui escono lo schema, l'esempio e la tabella dei campi.
import type { Archivio } from './calcoli.ts';
import { alimentiUsati, bereDel, giornoDi, somma, sommaPasti, spostaGiorno, ultimoPeso } from './calcoli.ts';
import { bandBreve, bandDi, giorniBand, quantoFa, statoBand } from './band.ts';
import { completo, consumo, obiettivo } from './corpo.ts';
import { fasciaGiorno } from './margine.ts';
import { ALLERGENI, energiaScelta, etaDi, nonScende, rifDi } from './persona.ts';
import { MOMENTI, NUTRIENTI, type Margini, type Nutriente, type Voce } from './tipi.ts';

export const CAMPI: { campo: string; serve: boolean; cosa: string }[] = [
  { campo: 'pasti[]', serve: false, cosa: 'uno per ogni momento in cui hai mangiato' },
  { campo: 'bere[]', serve: false, cosa: 'acqua, caffè, tè: nome, ml, caffeina_mg (la stima chi scrive il JSON), ora' },
  { campo: 'peso_kg', serve: false, cosa: 'il tuo peso' },
  { campo: 'attivita[]', serve: false, cosa: 'nome, minuti, kcal' },
  {
    campo: 'comprato[]',
    serve: false,
    cosa: 'la spesa, se ti va: nome, grammi, prezzo in euro, dura_giorni. Basta il nome',
  },
  {
    campo: 'scontrino',
    serve: false,
    cosa: 'giorno, ora e negozio stampati: se lo mandi due volte la spesa non raddoppia',
  },
  { campo: 'titolo', serve: true, cosa: 'il nome del pasto, breve' },
  { campo: 'momento', serve: false, cosa: MOMENTI.join(', ') },
  { campo: 'giorno', serve: false, cosa: 'solo se non è oggi: «ieri» oppure AAAA-MM-GG' },
  {
    campo: 'kcal_min, kcal_max',
    serve: false,
    cosa: 'il margine d’errore sulle calorie del pasto intero, stimato da chi scrive il JSON. Assente se è certo',
  },
  {
    campo: 'margini',
    serve: false,
    cosa: 'lo stesso per gli altri nutrienti del pasto: "proteine_g":[18,27]. Assenti quelli certi',
  },
  { campo: 'stimati', serve: false, cosa: 'le chiavi di per_100g che l’etichetta non riporta e che sono stimate' },
  { campo: 'ora', serve: false, cosa: 'solo se la dici: HH:MM' },
  { campo: 'alimenti[]', serve: true, cosa: 'gli ingredienti che contano, condimenti compresi' },
  { campo: 'nome', serve: true, cosa: 'con lo stato: «riso bianco, secco», «zucchine, cotte»' },
  { campo: 'grammi', serve: false, cosa: 'sempre un numero, stimato se non lo sai' },
  { campo: 'min, max', serve: false, cosa: 'fra quanto e quanto potrebbero essere i grammi. Assenti se sono certi' },
  { campo: 'come', serve: false, cosa: 'detta, etichetta, foto, abituale o stimata' },
  { campo: 'perche', serve: false, cosa: 'in poche parole, come sei arrivato ai grammi' },
  { campo: 'bevanda', serve: false, cosa: 'true se si beve: conta in quanto hai bevuto' },
  {
    campo: 'en',
    serve: false,
    cosa: 'nome inglese generico («pasta, cooked»): serve a controllare i valori con la tabella ufficiale',
  },
  {
    campo: 'giorno_completo',
    serve: false,
    cosa: 'true se quel giorno è segnato tutto: le medie contano solo i giorni completi',
  },
  { campo: 'avanzano', serve: false, cosa: 'nel pasto: quante porzioni uguali restano pronte per i prossimi giorni' },
  { campo: 'fonte', serve: false, cosa: '«etichetta» se i valori sono letti dalla confezione' },
  {
    campo: 'per_100g',
    serve: false,
    cosa: `${NUTRIENTI.length} valori per 100 g, con l’unità nel nome; null se ignoto`,
  },
];

const TIPICI: Partial<Record<string, number>> = {
  energia_kcal: 158,
  proteine_g: 5.8,
  carboidrati_g: 31,
  zuccheri_g: 0.6,
  grassi_g: 0.9,
  saturi_g: 0.2,
  fibra_g: 1.8,
  alcol_g: 0,
  calcio_mg: 7,
  ferro_mg: 0.5,
  magnesio_mg: 18,
  potassio_mg: 44,
  zinco_mg: 0.5,
  sodio_mg: 1,
  vitamina_a_ug: 0,
  vitamina_c_mg: 0,
  vitamina_d_ug: 0,
  vitamina_b12_ug: 0,
  folato_ug: 7,
  caffeina_mg: 0,
};
const BERE_ESEMPIO = [
  { nome: 'Acqua', ml: 500 },
  { nome: 'Espresso', ml: 30, caffeina_mg: 63 },
];
export const esempioScontrino = () =>
  JSON.stringify(
    {
      ciba: 2,
      scontrino: { giorno: '2026-12-24', ora: '18:32', negozio: 'Lidl' },
      comprato: [
        { nome: 'uova', grammi: 360, prezzo: 1.99, dura_giorni: 18 },
        { nome: 'mozzarella', grammi: 250, prezzo: 1.78, dura_giorni: 10 },
      ],
    },
    null,
    1,
  );
export const esempioFormato = () =>
  JSON.stringify(
    {
      ciba: 2,
      pasti: [
        {
          titolo: 'Pasta in bianco',
          momento: 'pranzo',
          kcal_min: 300,
          kcal_max: 430,
          margini: { proteine_g: [10, 17], carboidrati_g: [55, 87], ferro_mg: [0.6, 1.8], magnesio_mg: [28, 58] },
          alimenti: [
            {
              nome: 'pasta di semola, cotta',
              grammi: 230,
              min: 180,
              max: 280,
              come: 'stimata',
              perche: 'piatto normale, circa 90 g a crudo',
              en: 'pasta, cooked',
              per_100g: Object.fromEntries(NUTRIENTI.map(n => [n.k, TIPICI[n.k] ?? 0])),
            },
          ],
        },
      ],
      bere: BERE_ESEMPIO,
    },
    null,
    1,
  );

/** JSON Schema: per chi sa già che cosa fare e deve solo rispettare i campi (agenti, structured output). */
export function schemaFormato() {
  const num = (d: string) => ({ type: 'number', minimum: 0, description: d });
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'Dati per Ciba',
    type: 'object',
    description:
      'Basta una delle parti: pasti, bere, attivita, peso_kg o comprato. I dati parziali vanno bene, ma stima tutto quello che si può stimare.',
    required: ['ciba'],
    anyOf: [
      { required: ['pasti'] },
      { required: ['bere'] },
      { required: ['attivita'] },
      { required: ['peso_kg'] },
      { required: ['comprato'] },
      { required: ['giorno_completo'] },
    ],
    properties: {
      ciba: { const: 2, description: 'Versione del formato' },
      bere: {
        type: 'array',
        description: 'Ciò che si beve senza calorie: acqua, caffè, tè, tisane',
        items: {
          type: 'object',
          required: ['nome'],
          properties: {
            nome: { type: 'string' },
            ml: num('Quantità in millilitri'),
            caffeina_mg: num('Caffeina di questa porzione, sempre stimata da chi scrive il JSON'),
            ora: { type: 'string' },
            giorno: { type: 'string' },
          },
        },
      },
      attivita: {
        type: 'array',
        items: {
          type: 'object',
          required: ['nome'],
          properties: {
            nome: { type: 'string' },
            minuti: num('Durata'),
            kcal: num('Energia spesa, stimata'),
            ora: { type: 'string' },
            giorno: { type: 'string' },
          },
        },
      },
      peso_kg: num('Peso corporeo'),
      giorno_completo: { type: 'boolean', description: 'true se quel giorno è segnato tutto' },
      scontrino: {
        type: 'object',
        description:
          'Da dove viene «comprato». Con giorno e ora stampati, lo stesso scontrino mandato due volte non raddoppia',
        properties: {
          giorno: { type: 'string', description: 'AAAA-MM-GG' },
          ora: { type: 'string', description: 'HH:MM' },
          negozio: { type: 'string' },
        },
      },
      comprato: {
        type: 'array',
        description: 'La spesa fatta. È indicativa: scade da sola e si scala con quello che si mangia',
        items: {
          type: 'object',
          required: ['nome'],
          properties: {
            nome: { type: 'string' },
            grammi: num('Peso di tutta la riga: pezzi per peso di uno. Solo se noto'),
            prezzo: num('Euro pagati per la riga, sconti già tolti'),
            dura_giorni: num('Per quanti giorni aspettarsi che resti in casa'),
          },
        },
      },
      pasti: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['titolo', 'alimenti'],
          properties: {
            titolo: { type: 'string', description: 'Nome breve del pasto' },
            momento: { enum: [...MOMENTI] },
            kcal_min: num('Margine d’errore: il pasto intero può avere almeno queste kcal'),
            kcal_max: num('Margine d’errore: il pasto intero può avere al massimo queste kcal'),
            margini: {
              type: 'object',
              description:
                'Margine d’errore degli altri nutrienti sul pasto intero: [minimo, massimo]. Assenti quelli certi',
              properties: Object.fromEntries(
                NUTRIENTI.filter(n => n.k !== 'energia_kcal').map(n => [
                  n.k,
                  { type: 'array', items: { type: 'number', minimum: 0 }, minItems: 2, maxItems: 2 },
                ]),
              ),
            },
            avanzano: num('Porzioni uguali rimaste pronte, solo se lo dice'),
            giorno: {
              type: 'string',
              description: 'Solo se non è oggi: "ieri" oppure AAAA-MM-GG. Se manca lo mette l’app',
            },
            ora: {
              type: 'string',
              pattern: '^\\d{2}:\\d{2}$',
              description: 'Solo se è stata detta. Se manca la mette l’app',
            },
            alimenti: {
              type: 'array',
              minItems: 1,
              items: {
                type: 'object',
                required: ['nome'],
                properties: {
                  nome: {
                    type: 'string',
                    description: 'In italiano, con lo stato in cui è pesato: "riso bianco, secco", "zucchine, cotte"',
                  },
                  grammi: num('Quantità mangiata, parte edibile. Se non è detta va stimata'),
                  min: num('Limite basso della stima dei grammi'),
                  max: num('Limite alto della stima dei grammi'),
                  come: {
                    enum: ['detta', 'etichetta', 'foto', 'abituale', 'stimata'],
                    description: 'Da dove viene la quantità',
                  },
                  perche: { type: 'string', description: 'Come si è arrivati ai grammi, in poche parole' },
                  bevanda: { type: 'boolean', description: 'true se l’alimento si beve' },
                  en: {
                    type: 'string',
                    description:
                      'Nome inglese generico nello stesso stato, per controllare i valori con la tabella CIQUAL. Non per i prodotti di marca',
                  },
                  stimati: {
                    type: 'array',
                    items: { enum: NUTRIENTI.map(n => n.k) },
                    description: 'Valori non scritti in etichetta e stimati',
                  },
                  fonte: { enum: ['etichetta', 'stima'], description: 'Da dove vengono i valori nutrizionali' },
                  per_100g: {
                    type: 'object',
                    description:
                      'Valori per 100 g nello stesso stato del nome. null = sconosciuto, mai 0 al posto di sconosciuto',
                    properties: Object.fromEntries(
                      NUTRIENTI.map(n => [
                        n.k,
                        { type: ['number', 'null'], minimum: 0, description: `${n.nome}, ${n.u} per 100 g` },
                      ]),
                    ),
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

/** Gli alimenti che l'altra chat può citare per nome, senza riscriverne i valori: Ciba li ha già. */
export function alimentiPerPrompt(a: Archivio, quanti = 40): string {
  const l = alimentiUsati(a)
    .filter(x => x.volte > 0 && Object.keys(x.d.per100).length)
    .slice(0, quanti);
  if (!l.length) return '';
  return `\n\nALIMENTI CHE USO SPESSO\nSe un alimento è uno di questi, nello stesso stato, scrivi il nome identico e lascia fuori per_100g: i valori la mia app li ha già. Se non dico quanto, parti dalla mia porzione solita e metti "come":"abituale".\n${l.map(x => `- ${x.d.nome} (di solito ${x.porzione} g)`).join('\n')}`;
}

const t1 = (n: number) => Math.round(n * 10) / 10;
const MACRO: Nutriente[] = ['energia_kcal', 'proteine_g', 'carboidrati_g', 'grassi_g', 'fibra_g'];
/** Fra quanto e quanto: solo dove qualcuno l'ha stimato. */
const margini = (pasti: Parameters<typeof fasciaGiorno>[0]) => {
  const l = NUTRIENTI.flatMap(({ k }) => {
    const f = fasciaGiorno(pasti, k);
    return f ? [[k, [t1(f.min), t1(f.max)]] as const] : [];
  });
  return l.length ? { margini: Object.fromEntries(l) } : {};
};
const LAVORI = { nessuno: 'nessuno', seduto: 'seduto', piedi: 'in piedi', fisico: 'fisico' };
/** Chi è. Mancano i campi che non ha detto. */
function personaPerAnalisi(a: Archivio, oggi: string) {
  const p = a.profilo(),
    adesso = new Date(`${oggi}T12:00`),
    peso = ultimoPeso(a, oggi),
    c = consumo(a, oggi);
  const x = {
    sesso: p.sesso && (p.sesso === 'm' ? 'uomo' : 'donna'),
    eta: etaDi(p, adesso) ?? undefined,
    altezza_cm: p.altezza_cm,
    peso_kg: peso?.kg,
    peso_del: peso?.giorno,
    grasso_pct: p.grasso_pct,
    peso_che_vorrei_kg: p.peso_meta,
    kg_a_settimana_voluti: p.ritmo_kg,
    gravidanza_o_allattamento: p.gravidanza,
    contare_puo_farmi_male: p.delicato,
    lavoro: p.lavoro && LAVORI[p.lavoro],
    passi_in_un_giorno_normale: p.passi_solito,
    sport: p.sport,
    ore_di_sport_a_settimana: p.sport_ore,
    allergie_o_intolleranze: p.allergie?.length
      ? ALLERGENI.filter(y => p.allergie!.includes(y.k)).map(y => y.nome.toLowerCase())
      : undefined,
    consumo_misurato: c.kcal
      ? { kcal_al_giorno: Math.round(c.kcal), giorni_completi: c.giorni, pesate: c.pesate }
      : undefined,
    da_sapere: a.tutte('ricordo').map(r => r.d.testo),
  };
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v != null && (!Array.isArray(v) || v.length)));
}
const mediaDi = (l: (number | null | undefined)[]) => {
  const x = l.filter((v): v is number => v != null);
  return x.length ? x.reduce((s, v) => s + v, 0) / x.length : undefined;
};
/** I conti li fa Ciba: un modello linguistico che somma novanta giorni a mente sbaglia. */
function settimanePerAnalisi(a: Archivio, da: string, fine: string) {
  const out: object[] = [];
  for (let f = fine; f >= da; f = spostaGiorno(f, -7)) {
    const i = [6, 5, 4, 3, 2, 1, 0].map(n => spostaGiorno(f, -n)).filter(g => g >= da);
    const interi = i.filter(g => completo(a, g).si).map(g => sommaPasti(a.pastiDel(g).map(x => x.d)).valori);
    const segnati = i.filter(g => a.pastiDel(g).length).length;
    const att = a.tutte('attivita').filter(x => i.includes(x.d.giorno));
    const kg = mediaDi(i.map(g => a.prendi('peso', g)?.d.kg)),
      sonno = mediaDi(i.map(g => bandDi(a, g)?.sonno_min));
    if (!segnati && !att.length && kg == null) continue;
    out.unshift({
      da: i[0],
      a: f,
      giorni_con_pasti: segnati,
      giorni_completi: interi.length,
      ...(interi.length
        ? { media_al_giorno: Object.fromEntries(MACRO.map(k => [k, Math.round(mediaDi(interi.map(v => v[k])) ?? 0)])) }
        : {}),
      ...(kg != null ? { peso_medio_kg: t1(kg) } : {}),
      ...(sonno != null ? { sonno_medio_min: Math.round(sonno) } : {}),
      ...(att.length
        ? { allenamenti: att.length, minuti_di_attivita: att.reduce((s, x) => s + (x.d.minuti ?? 0), 0) }
        : {}),
    });
  }
  return out;
}
/** Che cosa chiedere quando la domanda non c'è già: la lettura di un periodo portata in un'altra chat. */
export const DOMANDA_PERIODO =
  'Che cosa si vede davvero nei numeri, che cosa manca più spesso e da quali alimenti dipende, se cibo, movimento e sonno si muovono insieme, e due o tre cambiamenti concreti, economici e veloci. Senza giudizi, e dimmi quando i dati non bastano.';
/** I dati degli ultimi giorni con la spiegazione dei campi: solo i dati, che cosa farne lo dice chi li usa. */
export function datiPerAnalisi(a: Archivio, giorni: number, oggi = giornoDi(new Date()), fino?: string): string {
  const tutte = [
    ...new Set([
      ...a.tutte('pasto').map(x => x.d.giorno),
      ...a.tutte('attivita').map(x => x.d.giorno),
      ...giorniBand(a),
      ...a.tutte('sorso').map(x => x.d.giorno),
      ...a.tutte('peso').map(x => x.d.giorno),
    ]),
  ]
    .filter(g => g <= oggi)
    .sort();
  // Se nel periodo chiesto non c'è niente si parte dall'ultimo giorno con pasti, e lo si dice.
  const vecchi = tutte.length > 0 && tutte.at(-1)! < spostaGiorno(oggi, 1 - giorni);
  const ultimo =
    a
      .tutte('pasto')
      .map(x => x.d.giorno)
      .sort()
      .at(-1) ?? tutte.at(-1)!;
  const fine = fino ?? (vecchi ? ultimo : oggi);
  const chiesto = spostaGiorno(fine, 1 - giorni);
  // «Tutto» parte dal primo giorno che c'è.
  const da = giorni > 366 && tutte[0] ? tutte[0] : chiesto;
  const date = tutte.filter(g => g >= da && g <= fine);
  const p = a.profilo(),
    kgOra = ultimoPeso(a)?.kg,
    energia = energiaScelta(p, kgOra);
  const sb = statoBand(a, oggi);
  const righe = date.map(g => {
    const ps = a.pastiDel(g);
    const s = sommaPasti(ps.map(x => x.d));
    const att = a
      .tutte('attivita')
      .filter(x => x.d.giorno === g)
      .map(({ d: { giorno: _, ...x } }) => x);
    const band = bandBreve(bandDi(a, g));
    const kg = a.prendi('peso', g)?.d.kg;
    const bev = bereDel(a, g);
    return {
      giorno: g,
      ...(ps.length
        ? {
            completo: completo(a, g).si,
            obiettivo_kcal: obiettivo(a, g, new Date(`${oggi}T23:59`)).energia,
            totale: Object.fromEntries(Object.entries(s.valori).map(([k, v]) => [k, t1(v)])),
            ...(s.parziali.size ? { totali_incompleti: [...s.parziali].filter(k => s.valori[k] != null) } : {}),
            ...margini(ps.map(x => x.d)),
            pasti: ps.map(x => ({
              ora: x.d.ora,
              momento: x.d.momento,
              titolo: x.d.titolo,
              kcal: Math.round(somma(x.d.voci).valori.energia_kcal ?? 0),
              proteine_g: Math.round(somma(x.d.voci).valori.proteine_g ?? 0),
              alimenti: x.d.voci.map(
                v =>
                  `${v.nome} ${Math.round(v.grammi)} g${v.min != null ? ` (fra ${Math.round(v.min)} e ${Math.round(v.max!)})` : ''}`,
              ),
            })),
          }
        : { pasti: 'nessuno registrato' }),
      ...(bev.voci.length
        ? {
            bevuto_ml: Math.round(bev.ml),
            caffeina: bev.voci.filter(v => v.caffeina).map(v => `${v.ora} ${v.nome} ${Math.round(v.caffeina)} mg`),
          }
        : {}),
      ...(att.length ? { attivita: att } : {}),
      ...(band ? { band } : {}),
      ...(kg ? { peso_kg: kg } : {}),
    };
  });
  const rif = Object.fromEntries(NUTRIENTI.filter(n => n.rif).map(n => [n.k, rifDi(n.k, p)]));
  return `Questi sono i miei dati alimentari e di movimento dal ${da} al ${fine}, esportati dalla mia app Ciba il ${oggi}.${vecchi ? ` Attenzione: dopo il ${fine} (${quantoFa(fine, oggi)}) non ho registrato altri pasti, quindi parlano di allora e non di adesso.` : ''}

COME LEGGERLI
- I giorni che mancano, o con pasti "nessuno registrato", sono senza dati: non sono digiuni e non entrano nelle medie.
- "completo": false vuol dire che quel giorno manca qualche pasto: dice che cosa ho mangiato, non quanto. Le medie si fanno solo sui giorni completi.
- "persona" dice chi sono e che cosa voglio. "consumo_misurato", se c'è, viene da quanto ho mangiato e da come si è mosso il peso: per me vale più di una formula.
- "settimane" ha le medie già calcolate, solo sui giorni completi: parti da lì e non rifare le somme a mente. I giorni servono per capire il perché.
- "margini" dice fra quanto e quanto può stare il totale del giorno, per ogni nutriente.
- "obiettivo_kcal" cambia con il movimento di quel giorno.
- Molte quantità sono stime: dove c'è un intervallo, il valore vero sta lì dentro. Non trarre conclusioni da differenze più piccole dell'incertezza.
- "totali_incompleti" elenca i valori che per qualche alimento non si conoscono: il totale vero è più alto.
- "bevuto_ml" e "caffeina" ci sono solo nei giorni in cui li ho segnati.
- "band" viene da uno smart band: passi, kcal di movimento, sonno in minuti e orari, battito. Con poche "ore_al_polso" passi e kcal sono più bassi del vero.${sb?.ferma ? ` Non la porto dal ${sb.ultimo} (${quantoFa(sb.ultimo, oggi)}): quei dati descrivono allora, non adesso.` : ''}
- I miei obiettivi: ${[energia && `${energia} kcal`, p.proteine_g && `${p.proteine_g} g di proteine`].filter(Boolean).join(' e ')} al giorno.${nonScende(p, kgOra) ? ' Non propormi di dimagrire, tagliare calorie o saltare pasti.' : ''}${p.direzione ? ` ${p.direzione}` : ''}

\`\`\`json
${JSON.stringify({ persona: personaPerAnalisi(a, oggi), riferimenti_al_giorno: rif, settimane: settimanePerAnalisi(a, da, fine), giorni: righe })}
\`\`\``;
}

/** Un pasto nel formato che si può reincollare. */
export const esporta = (
  p: {
    titolo: string;
    giorno: string;
    ora: string;
    momento: string;
    margine?: { min: number; max: number };
    margini?: Margini;
  },
  voci: Voce[],
) => ({
  titolo: p.titolo,
  giorno: p.giorno,
  ora: p.ora,
  momento: p.momento,
  ...(p.margine ? { kcal_min: p.margine.min, kcal_max: p.margine.max } : {}),
  ...(p.margini ? { margini: p.margini } : {}),
  alimenti: voci.map(v => ({
    nome: v.nome,
    grammi: v.grammi,
    ...(v.min != null ? { min: v.min, max: v.max } : {}),
    come: v.come,
    ...(v.perche ? { perche: v.perche } : {}),
    ...(v.bevanda ? { bevanda: true } : {}),
    per_100g: v.per100,
  })),
});
