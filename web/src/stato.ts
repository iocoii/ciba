// Il cuore dell'app: tiene l'archivio in memoria, lo salva qui, manda i messaggi al cervello e si allinea con gli altri nodi.
// Nessun nodo è necessario agli altri: ognuno ha tutti i dati e quando ne incontra un altro si scambiano le novità.
import { LINGUA, tn } from '../../nucleo/lingua.ts';
import { CODEX } from '../../nucleo/casa.ts';
import { chiaveQui, httpQui } from './chiavi.ts';
import { diretto, esempio, soloWeb, tieniSenzaRete } from './vetrina.ts';
import { useSyncExternalStore } from 'react';
import { Archivio, dataDi, giornoDi, nuovoId, oraDi, momentoDa, somma, spostaGiorno } from '../../nucleo/calcoli.ts';
import { annulla, applica, senzaValori, slug, type Esito } from '../../nucleo/applica.ts';
import { ErroreJson, leggi, sembraJson, trovaJson } from '../../nucleo/json.ts';
import {
  chiediApi,
  ErroreMotore,
  modelliApi,
  segnaposto,
  type Causa,
  type ConfigApi,
  type Richiesta,
} from '../../nucleo/motori.ts';
import {
  aggiungi,
  chiediATutti,
  LUNA,
  luna,
  nomeCervello,
  PROVA,
  ripulito,
  type Cervello,
} from '../../nucleo/cervelli.ts';
import { chiama, type StatoPc } from './pc.ts';
import {
  LETTURA_PERIODO,
  messaggio,
  messaggioMargine,
  messaggioSpesa,
  SISTEMA_MARGINE,
  ISTRUZIONI,
  promptEsterno,
  promptScontrino,
  SISTEMA,
  SISTEMA_SPESA,
} from '../../nucleo/prompt.ts';
import { datiPerAnalisi, DOMANDA_PERIODO, esporta } from '../../nucleo/formato.ts';
import {
  MOMENTI,
  PROFILO_INIZIALE,
  type Alimento,
  type Momento,
  type Nutriente,
  type Pasto,
  type Riga,
  type Tipi,
  type Tipo,
  type Valori,
  type Voce,
} from '../../nucleo/tipi.ts';
import { copia, incolla, nativo, rete, telefono, vibra } from './guscio.ts';
import { allenamentoStrano, righeBand } from '../../nucleo/band.ts';
import { obiettivo } from '../../nucleo/corpo.ts';
import { chiediAvvisi, daSistemare } from './sistemare.ts';
import { DOMANDA, type Promemoria } from './promemoria.tsx';
import { aggiungiALista, dalCarrello, giaComprate } from '../../nucleo/lista.ts';
import { margineDopo, marginiDopo } from '../../nucleo/margine.ts';
import { regolaBere, type CosaBevi } from '../../nucleo/bere.ts';
import { compra } from '../../nucleo/dispensa.ts';
import { avanzi, daSegnare, radiceRip } from '../../nucleo/ripete.ts';
import { gruppoDi } from '../../nucleo/scaffale.ts';
import { promptSpesa, type Pensata } from '../../nucleo/idea.ts';
import { daRaccontare, frasi, settimana } from '../../nucleo/settimana.ts';
import { daMostrare, domandaSegnale, segnali, type Segnale } from '../../nucleo/segnali.ts';
import { DA_GUARDARE, type Fonte } from '../../nucleo/dispositivi.ts';
import { SISTEMA_ETICHETTA, SISTEMA_MANCANTI, etichettaDa, mancantiDi, stimeDa } from '../../nucleo/etichetta.ts';
import { apriTabella, type DatiTabella, type Tabella } from '../../nucleo/tabella.ts';
import { buttaFoto, daB64, inB64, prendiScontrino, type FotoPresa } from './foto.ts';
import { apriMemoria, leggiCosa, leggiFoto, leggiRighe, salvaCosa, salvaRighe } from './memoria.ts';

export interface Invio {
  id: string;
  testo: string;
  foto: string[];
  oraFoto: (string | null)[];
  giorno: string;
  pastoId?: string;
  creato: number;
  stato: 'coda' | 'capisco' | 'fermo' | 'altrove';
  /** è per la chat: anche se non parte, un provider non lo deve ricevere da solo */ chat?: boolean;
  /** quando l'hai portato in un'altra chat */ portato?: number;
  /** che cosa leggere al posto del testo, se il testo è scritto per il modello */ mostra?: string;
  /** la lettura di un periodo: il suo nome e i suoi giorni */ titolo?: string;
  /** è la spesa: si legge lo scontrino, non si registra un pasto */ spesa?: boolean;
  /** il segnale da interpretare */ segnale?: string;
  periodo?: { da: string; a: string };
  errore?: string;
  causa?: Causa;
  riprova?: number;
}
export interface Nodo {
  id: string;
  nome: string;
  indirizzi: string[];
  chiave: string;
  dal: number;
  visto?: number;
  vivo?: boolean;
  /** con che cosa capisce i pasti, da mostrare */ usa?: string;
  /** le righe che questo nodo non ha ancora ricevuto da qui */ coda: string[];
}
/** Le cose che capisce un modello. Ognuna può passare dal provider o dalla chat. */
export type Funzione = 'pasti' | 'scontrini' | 'spesa' | 'domande';
export interface Preferenze {
  /** dove va ogni funzione quando c'è un provider. Assente: al provider */ via?: Partial<
    Record<Funzione, 'app' | 'chat'>
  >;
  /** l'ultimo riepilogo aperto, dal suo lunedì */ settimanaVista?: string;
  /** false: niente notifica la domenica */ riepilogo?: boolean;
  /** l'ultima risposta incollata veniva da istruzioni superate */ istruzioniVecchie?: boolean;
  /** quale chat apre il pulsante accanto a «Incolla». Assente: il pulsante non c'è */ chatQuale?: ChatNota;
  /** l'ultimo «che cosa ci sta» chiuso */ ciStaVia?: string;
  /** i promemoria dei pasti. Assente: non gliel'ho ancora chiesto. Vuoto: ha detto di no */ promemoria?: Promemoria[];
  /** l'ultima volta che ha scaricato una copia */ copiaFatta?: string;
  /** false: niente segnali in Oggi */ segnali?: boolean;
  /** false: a pranzo e a cena non si dice che cosa ci sta. Assente segue i segnali */ ciSta?: boolean;
  /** usa anche ChatGPT o un'altra chat, con copia e incolla. Se non c'è un provider API, i messaggi vanno lì */ chat?: boolean;
  /** la pagina Spesa. Assente: chi usava già Ciba la tiene */ spesa?: boolean;
  /** acqua e caffè in Oggi e in Andamento. Assenti: chi usava già Ciba li tiene */ segnaAcqua?: boolean;
  segnaCaffe?: boolean;
  /** per quanti giorni si fa la spesa */ menuGiorni?: number;
  /** che cosa ha scritto l'ultima volta nella richiesta per la spesa */ menuTesto?: string;
  /** l'ultima lista pensata da un modello */ pensata?: Pensata & { dal: string };
  /** facoltative, spente di partenza */ bilancia?: boolean;
  copiaGiorno?: boolean;
  /** true: i segnali incerti li interpreta il modello senza chiedere */ interpreta?: boolean;
  /** da quali app e dispositivi arrivano i dati del corpo */ fonti?: Fonte[];
  /** chi capisce i pasti, in ordine */ cervelli?: Cervello[];
  /** legge passi, sonno, battito e peso da Health Connect */ salute?: boolean;
  /** nel prompt per le altre chat ci sono anche i tuoi alimenti */ promptAlimenti: boolean;
  /** ultimo formato usato col tocco rapido */ acqua: number;
  caffe: string;
  tema: 'sistema' | 'chiaro' | 'scuro';
  motore: 'luna' | 'api';
  api: ConfigApi;
  chiaveApi: boolean;
}
interface Risposta {
  testo: string;
  motore: 'luna' | 'api';
  modello?: string;
  nome?: string;
}
export interface Avviso {
  id: number;
  testo: string;
  azione?: { nome: string; fai: () => void };
  tono?: 'errore';
  /** Una domanda che aspetta un sì: cambiare schermata non la toglie. */
  resta?: boolean;
}

/** Quello che si chiede e quello che si salva devono essere la stessa cosa. */
const indirizziDi = (q: URLSearchParams) => (q.get('u') ?? '').split(',').filter(x => /^https?:\/\/[\w.:-]+$/.test(x));
const nomeDi = (q: URLSearchParams) => (q.get('n') ?? 'computer').slice(0, 40);

export const CHAT = {
  chatgpt: { nome: 'ChatGPT', url: 'https://chatgpt.com/' },
  gemini: { nome: 'Gemini', url: 'https://gemini.google.com/app' },
  claude: { nome: 'Claude', url: 'https://claude.ai/new' },
  grok: { nome: 'Grok', url: 'https://grok.com/' },
  meta: { nome: 'Meta AI', url: 'https://www.meta.ai/' },
} as const;
export type ChatNota = keyof typeof CHAT;

/** Capita di incollare qui il prompt invece della risposta. */
export const ePrompt = (t: string) =>
  t.includes('sei il mio stimatore di pasti') || t.includes('leggi i miei scontrini della spesa');
const impronta = (t: string) => {
  let h = 5381;
  for (const c of t.replace(/\s+/g, '')) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0;
  return `${h}-${t.length}`;
};

export class App {
  a = new Archivio();
  invii: Invio[] = [];
  nodi: Nodo[] = [];
  avviso: Avviso | null = null;
  private versoLaChat = new Set<string>();
  pronta = false;
  online = false;
  ultimoArrivo: string[] = [];
  /** Il pasto appena entrato: la schermata lo porta in vista. */
  /** una versione più nuova dell'app, pronta su uno dei tuoi computer */
  nuova: { url: string; codice: number } | null = null;
  private controllo = 0;
  arrivo: { id: string; giorno: string; sempre: boolean } | null = null;
  /** lo stato del computer, quando l'app è aperta nel suo browser */
  pc: StatoPc | null = null;
  /** che cosa non si è riusciti a leggere da Health Connect */ erroriCorpo: string[] = [];
  /** che cosa permette Android adesso, e quanti promemoria ha inghiottito */ tel: {
    avvisi: boolean;
    persi: number;
  } | null = null;
  pref: Preferenze = {
    tema: 'sistema',
    motore: 'luna',
    api: { fornitore: 'openai', base: '', modello: '' },
    chiaveApi: false,
    promptAlimenti: true,
    acqua: 200,
    caffe: 'Espresso',
  };
  private v = 0;
  private chi = new Set<() => void>();
  private lavora = false;
  private timer = 0;
  private inSync = false;
  private ancora = false;
  iscrivi = (f: () => void) => {
    this.chi.add(f);
    return () => {
      this.chi.delete(f);
    };
  };
  versione = () => this.v;
  cambia() {
    this.v++;
    for (const f of this.chi) f();
  }

  private inSfondo = false;
  private inCoda: Promise<void> | null = null;
  private tab: Promise<Tabella> | null = null;
  tabella() {
    return (this.tab ??= import('../../nucleo/tabella.json').then(m =>
      apriTabella(m.default as unknown as DatiTabella),
    ));
  }

  async avvia(sfondo = false) {
    this.inSfondo = sfondo;
    await apriMemoria();
    if (soloWeb && esempio) {
      this.pref.chat = true;
      await salvaRighe((await import('./esempio.ts')).righeEsempio());
    }
    for (const r of await leggiRighe()) this.a.righe.set(`${r.t}/${r.id}`, r);
    this.pref = { ...this.pref, ...(await leggiCosa<Preferenze>('preferenze')) };
    this.nodi = ((await leggiCosa<Nodo[]>('nodi')) ?? []).map(n => ({
      ...n,
      coda: n.coda ?? [],
      visto: n.coda ? n.visto : undefined,
    }));
    this.invii = ((await leggiCosa<Invio[]>('invii')) ?? []).map(i =>
      i.stato === 'capisco' ? { ...i, stato: 'coda' as const } : i,
    );
    // Fino alla 1.4 c'era una sola chiave: diventa il primo della lista, o il secondo se si preferiva Luna.
    if (telefono && !this.pref.cervelli) {
      const v = this.pref;
      const l = [luna()];
      if (v.chiaveApi && v.api.base) {
        const { coda } = await nativo<{ coda: string }>('chiave', { id: 'prima', base: v.api.base }).catch(() => ({
          coda: '',
        }));
        if (coda) l.splice(v.motore === 'api' ? 0 : 1, 0, { id: 'prima', ...v.api, acceso: true, coda });
      }
      await this.preferenze({ cervelli: l });
    }
    if (!telefono && !soloWeb && !this.nodi.some(n => n.id === 'qui'))
      this.nodi.unshift({
        id: 'qui',
        nome: 'questo computer',
        indirizzi: [location.origin],
        chiave: '',
        dal: 0,
        coda: [],
      });
    if (!this.a.righe.has('profilo/io')) await this.scrivi([{ t: 'profilo', id: 'io', agg: 0, d: PROFILO_INIZIALE }]);
    this.pronta = true;
    this.cambia();
    if (telefono) await this.vecchiaApp().catch(() => {});
    if (sfondo) return;
    void nativo('togliAvvisi').catch(() => {});
    // Le notifiche parlano la stessa lingua dell'app.
    void nativo('lingua', { lingua: LINGUA }).catch(() => {});
    this.avvisaAndroid();
    addEventListener('online', () => this.risveglia());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.risveglia();
    });
    setInterval(() => {
      if (!document.hidden) this.risveglia();
    }, 45_000);
    tieniSenzaRete();
    if (!telefono && !soloWeb) {
      void this.ricaricaPc();
      const e = new EventSource('/api/eventi');
      e.onmessage = () => void this.sincronizza();
    }
    this.risveglia();
  }
  async guardaTelefono() {
    if (!telefono) return;
    const x = await nativo<{ avvisi: boolean; persi?: number }>('comeSfondo').catch(() => null);
    if (x && (x.avvisi !== this.tel?.avvisi || (x.persi ?? 0) !== this.tel?.persi)) {
      this.tel = { avvisi: x.avvisi, persi: x.persi ?? 0 };
      this.cambia();
    }
  }
  async sbloccaAvvisi() {
    await chiediAvvisi();
    await this.guardaTelefono();
  }
  risveglia() {
    void this.guardaTelefono();
    void this.rispostaPronta();
    void this.comandi()
      .then(() => this.corpo())
      .then(() => this.sincronizza())
      .then(() => this.scrivi(daSegnare(this.a)))
      .then(() => {
        void this.versioni();
        return this.smaltisci();
      })
      .then(() => this.interpretaDaSolo())
      .then(() => this.copiaGiornaliera());
  }
  /** Quello che Ciba fa quando non la stai guardando: capisce i messaggi in coda, legge il corpo, si allinea, mette via una copia. */
  async sfondo(): Promise<number> {
    this.inSfondo = true;
    try {
      for (const i of this.invii) i.riprova = undefined;
      await this.comandi();
      await this.corpo();
      await this.sincronizza();
      await this.scrivi(daSegnare(this.a));
      await this.smaltisci();
      await this.interpretaDaSolo().catch(() => {});
      await this.inCoda;
      await this.avvisaSettimana().catch(() => {});
      await this.avvisaGuasti().catch(() => {});
      await this.copiaGiornaliera();
      await this.sincronizza();
      return this.invii.filter(i => i.stato === 'coda').length;
    } finally {
      this.inSfondo = false;
    }
  }
  /** Le risposte date dalla notifica: «Annulla», un'opzione, una correzione scritta lì. */
  private async comandi() {
    if (!telefono) return;
    const { comandi } = await nativo<{
      comandi: { tipo: 'annulla' | 'testo'; id?: string; pasto?: string; testo?: string }[];
    }>('comandi').catch(() => ({ comandi: [] }));
    if (!comandi.length) return;
    const annulli = (await leggiCosa<Record<string, Riga[]>>('annulli')) ?? {};
    for (const c of comandi) {
      if (c.tipo === 'annulla' && c.id && annulli[c.id])
        await this.scrivi(
          annulli[c.id].map(
            r => ({ ...r, agg: Math.max(Date.now(), (this.a.righe.get(`${r.t}/${r.id}`)?.agg ?? 0) + 1) }) as Riga,
          ),
        );
      else if (c.tipo === 'testo' && c.testo) {
        const p = c.pasto ? this.a.prendi('pasto', c.pasto) : undefined;
        this.invii.push({
          id: nuovoId(),
          testo: p?.d.domanda ? `${p.d.domanda.testo} ${c.testo}` : c.testo,
          foto: [],
          oraFoto: [],
          giorno: p?.d.giorno ?? giornoDi(new Date()),
          pastoId: p?.id,
          creato: Date.now(),
          stato: 'coda',
        });
      }
    }
    await this.salvaInvii();
  }
  /** Passi, sonno, battito e peso letti dal telefono. Ogni giorno resta il suo: qui non si inventa e non si sposta niente. */
  async corpo(giorni = 8): Promise<number> {
    if (!telefono || !this.pref.salute) return 0;
    try {
      const x = await nativo<{
        days: unknown[];
        pesi: { giorno: string; kg: number }[];
        attivita: { id: string; giorno: string; ora: string; nome: string; minuti: number; kcal?: number }[];
        errori?: string[];
        fonti?: Fonte[];
      }>('salute', { azione: 'leggi', giorni });
      this.erroriCorpo = x.errori ?? [];
      if (x.fonti?.length && JSON.stringify(x.fonti) !== JSON.stringify(this.pref.fonti))
        await this.preferenze({ fonti: x.fonti });
      const righe: Riga[] = righeBand({ ...x, fonte: 'salute' });
      for (const p of x.pesi)
        if (!this.a.righe.has(`peso/${p.giorno}`))
          righe.push({
            t: 'peso',
            id: p.giorno,
            agg: Date.now(),
            d: { giorno: p.giorno, kg: Math.round(p.kg * 10) / 10 },
          });
      for (const { id, ...d } of x.attivita)
        if (!allenamentoStrano(d) && !this.a.righe.has(`attivita/salute-${id}`))
          righe.push({ t: 'attivita', id: `salute-${id}`, agg: Date.now(), d: { ...d, letta: true } });
      for (const r of this.a.tutte('attivita'))
        if (r.d.letta && allenamentoStrano(r.d)) righe.push({ ...r, via: true, agg: Date.now() });
      const nuove = righe.filter(
        r => r.via || JSON.stringify(this.a.righe.get(`${r.t}/${r.id}`)?.d) !== JSON.stringify(r.d),
      );
      await this.scrivi(nuove);
      return righe.length;
    } catch (e) {
      this.erroriCorpo = [(e as Error).message];
      return 0;
    }
  }
  /** Una copia al giorno nella cartella Documenti/Ciba, che resta anche se l'app si disinstalla. */
  private async copiaGiornaliera() {
    if (!telefono) return;
    const oggi = giornoDi(new Date());
    if ((await leggiCosa('copia')) === oggi || !this.a.tutte('pasto').length) return;
    const testo = JSON.stringify({ ciba_copia: 1, righe: [...this.a.righe.values()] });
    try {
      await nativo('copiaDati', { nome: 'ciba-ultima.json', testo });
      await nativo('copiaDati', { nome: `ciba-${oggi.slice(0, 7)}.json`, testo });
      await salvaCosa('copia', oggi);
    } catch {
      /* domani */
    }
  }
  /** Le app che possono scrivere passi e sonno: tutte quelle che parlano con Health Connect, più quelle note che ancora non lo dichiarano. */
  async appCorpo() {
    return (
      await nativo<{ app: { app: string; nome: string; scrive: boolean }[] }>('appSalute', { app: DA_GUARDARE }).catch(
        () => ({ app: [] }),
      )
    ).app;
  }
  completo(giorno: string, si: boolean) {
    return this.metti('giorno', giorno, { completo: si });
  }
  /** Chi l'ha scaricata da GitHub non deve andare a cercare le versioni nuove: una domanda al giorno, senza dire chi è. */
  private async versionePubblica() {
    const repo = import.meta.env.VITE_REPO as string;
    if (!telefono || !repo || this.nuova) return;
    const oggi = giornoDi(new Date());
    if ((await leggiCosa('versione-chiesta')) === oggi) return;
    const x = await rete({
      url: `https://api.github.com/repos/${repo}/releases/latest`,
      metodo: 'GET',
      intestazioni: { 'user-agent': 'Ciba' },
    });
    if (x.stato !== 200) return;
    await salvaCosa('versione-chiesta', oggi);
    const d = JSON.parse(x.testo) as { tag_name: string; assets?: { name: string; browser_download_url: string }[] };
    const apk = d.assets?.find(z => z.name.endsWith('.apk'))?.browser_download_url;
    const n = (v: string) =>
      v
        .replace(/^v/, '')
        .split('.')
        .reduce((s, y) => s * 1000 + (Number.parseInt(y) || 0), 0);
    if (apk && n(d.tag_name) > n(import.meta.env.VITE_VERSIONE as string)) {
      this.nuova = { url: apk, codice: Infinity };
      this.cambia();
    }
  }
  private async versioni() {
    void this.versionePubblica().catch(() => {});
    if (!telefono || Date.now() - this.controllo < 10 * 60_000 || !this.nodi.some(n => n.vivo)) return;
    this.controllo = Date.now();
    const { codice } = await nativo<{ codice: number }>('versione').catch(() => ({ codice: Infinity }));
    for (const n of this.nodi)
      if (n.vivo)
        try {
          const x = await this.verso(n, '/api/stato');
          const d = JSON.parse(x.testo) as { apk?: number; cervelli?: Cervello[] };
          if (d.cervelli)
            n.usa = d.cervelli
              .filter(c => c.acceso)
              .map(c => `${nomeCervello(c)} (${c.modello})`)
              .join(', poi ');
          if (x.stato === 200 && d.apk && d.apk > codice && d.apk > (this.nuova?.codice ?? 0))
            this.nuova = { url: `${n.indirizzi[0]}/ciba.apk`, codice: d.apk };
        } catch {
          /* riprova più tardi */
        }
    if (this.nuova) this.cambia();
  }
  async aggiorna() {
    if (!this.nuova) return;
    this.di('Scarico la versione nuova…');
    try {
      await nativo('aggiorna', { url: this.nuova.url });
    } catch (e) {
      this.di((e as Error).message, undefined, 'errore');
    }
  }

  async scrivi(righe: Riga[], daNodo?: string) {
    const buone = righe.filter(r => this.a.accogli(r));
    if (!buone.length) return;
    for (const n of this.nodi)
      if (n.id !== daNodo && n.visto) n.coda = [...new Set([...n.coda, ...buone.map(r => `${r.t}/${r.id}`)])];
    await salvaRighe(buone);
    await salvaCosa('nodi', this.nodi);
    this.cambia();
    this.riquadro();
    if (!daNodo || this.nodi.length > 1) {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => void this.sincronizza(), 600);
    }
  }
  metti<T extends Tipo>(t: T, id: string, d: Tipi[T]) {
    const c = this.a.righe.get(`${t}/${id}`);
    return this.scrivi([{ t, id, agg: Math.max(Date.now(), (c?.agg ?? 0) + 1), d } as unknown as Riga]);
  }
  async togli(t: Tipo, id: string, nome: string) {
    const c = this.a.righe.get(`${t}/${id}`);
    if (!c) return;
    await this.scrivi([{ ...c, via: true, agg: Math.max(Date.now(), c.agg + 1) }]);
    this.di(`${tn(nome)}: tolto`, { nome: 'Annulla', fai: () => void this.scrivi([this.rimessa(c)]) });
  }
  /** Una riga com'era, più nuova di qualunque cosa ci sia adesso: anche se arriva da un orologio avanti, l'Annulla vince. */
  private rimessa<T extends Riga>(r: T, via?: boolean): T {
    const ora = this.a.righe.get(`${r.t}/${r.id}`)?.agg ?? 0;
    return { ...r, ...(via ? { via: true } : {}), agg: Math.max(Date.now(), ora + 1) };
  }
  pasto(id: string, cambia: Partial<Pasto>) {
    const c = this.a.prendi('pasto', id);
    if (c) return this.metti('pasto', id, { ...c.d, ...cambia });
  }
  di(testo: string, azione?: Avviso['azione'], tono?: 'errore', dura = azione ? 5500 : 3200) {
    const id = Date.now();
    this.avviso = { id, testo, azione, tono };
    this.cambia();
    setTimeout(() => {
      if (this.avviso?.id === id) {
        this.avviso = null;
        this.cambia();
      }
    }, dura);
  }
  async preferenze(p: Partial<Preferenze>) {
    this.pref = { ...this.pref, ...p };
    this.cambia();
    await salvaCosa('preferenze', this.pref);
    if (p.promemoria || p.cervelli) this.avvisaAndroid();
  }

  // ---- dal messaggio al diario ----
  async manda(
    testo: string,
    foto: FotoPresa[],
    giorno: string,
    pastoId?: string,
    titolo?: string,
    /** solo per questo messaggio; altrimenti vale la scelta nelle Impostazioni */ dove?: 'app' | 'chat',
  ) {
    this.avviso = null;
    for (const f of foto) await this.metti('foto', f.id, { mime: f.mime, larghezza: f.larghezza, altezza: f.altezza });
    if (!foto.length && sembraJson(testo)) return this.importa(testo);
    const domanda = !pastoId && !foto.length && (!!titolo || /\?\s*$/.test(testo));
    const chat = !this.puoChiedere()
      ? this.inChat()
      : (dove ?? (this.viaChat(domanda ? 'domande' : 'pasti') ? 'chat' : 'app')) === 'chat';
    const id = nuovoId();
    this.invii.push({
      id,
      testo: testo.trim(),
      foto: foto.map(f => f.id),
      oraFoto: foto.map(f => f.ora),
      giorno,
      pastoId,
      ...(titolo ? { titolo } : {}),
      creato: Date.now(),
      stato: 'coda',
    });
    await this.salvaInvii();
    if (chat) return this.inviaAllaChat(id);
    void this.smaltisci();
    if (telefono && !(await leggiCosa('avvisi-chiesti'))) {
      await salvaCosa('avvisi-chiesti', true);
      void nativo('permessoAvvisi').catch(() => {});
    }
  }
  /** Le foto di uno scontrino. Restano solo qui, e solo finché non è stato letto: non entrano nel diario e non vanno sugli altri dispositivi. */
  async scontrino(foto: Blob[], testo = '') {
    const ids: string[] = [];
    for (const f of foto)
      if (f.type.startsWith('image/') || !f.type)
        try {
          ids.push(...(await prendiScontrino(f)));
        } catch {
          this.di('Questa foto non si apre', undefined, 'errore');
        }
    if (!ids.length) return;
    this.avviso = null;
    vibra(10);
    const id = nuovoId();
    this.invii.push({
      id,
      testo: testo.trim(),
      foto: ids,
      oraFoto: [],
      giorno: giornoDi(new Date()),
      spesa: true,
      creato: Date.now(),
      stato: 'coda',
    });
    await this.salvaInvii();
    if (this.viaChat('scontrini')) return this.inviaAllaChat(id);
    void this.smaltisci();
  }
  /** Chiede al cervello di leggere i giorni che si stanno guardando, non gli ultimi e basta. */
  async leggiPeriodo(da: string, a: string, titolo: string) {
    const id = nuovoId();
    this.invii.push({
      id,
      testo: LETTURA_PERIODO,
      titolo,
      periodo: { da, a },
      foto: [],
      oraFoto: [],
      giorno: giornoDi(new Date()),
      creato: Date.now(),
      stato: 'coda',
    });
    await this.salvaInvii();
    if (this.viaChat('domande')) return this.inviaAllaChat(id);
    void this.smaltisci();
  }
  // ---- segnali ----
  letto(id: string) {
    return this.metti('visto', id, { giorno: giornoDi(new Date()) });
  }
  /** C'è almeno un modello a cui si può chiedere? */
  puoChiedere() {
    return this.pronti().length > 0;
  }
  /** Se mostrare quello che ha bisogno di un modello. Finché il computer non ha risposto si suppone di sì, così niente lampeggia. */
  conModello() {
    return this.puoChiedere() || (!diretto && !this.pc);
  }
  conCiSta() {
    return this.pref.ciSta ?? this.pref.segnali !== false;
  }
  conSpesa() {
    return this.pref.spesa !== false;
  }
  conAcqua() {
    return this.pref.segnaAcqua !== false;
  }
  conCaffe() {
    return this.pref.segnaCaffe !== false;
  }
  /** Quello che si nota, senza le cose che ha scelto di non seguire. */
  segnali() {
    return segnali(this.a).filter(
      s => (this.conAcqua() || !/^acqua/.test(s.id)) && (this.conCaffe() || !/caffe/.test(s.id)),
    );
  }
  /** Una band o un orologio ci sono: collegati adesso, oppure hanno già lasciato dei dati. */
  conBand() {
    return !!this.pref.salute || this.a.tutte('band').length > 0;
  }
  /** Nessun provider pronto, ma la chat sì: tutto passa di lì. Con tutti e due decide la persona, messaggio per messaggio. */
  inChat() {
    return !!this.pref.chat && !this.pronti().length;
  }
  /** Questa funzione passa dalla chat: perché non c'è altro, o perché l'ha scelto lui. */
  viaChat(f: Funzione) {
    return this.puoChiedere() ? this.pref.via?.[f] === 'chat' : this.inChat();
  }
  /** Il provider può rispondere, e per questa funzione è lui che deve farlo. */
  perApi(f: Funzione) {
    return this.puoChiedere() && !this.viaChat(f);
  }
  scegliVia(f: Funzione, dove: 'app' | 'chat') {
    return this.preferenze({ via: { ...this.pref.via, [f]: dove }, ...(dove === 'chat' ? { chat: true } : {}) });
  }
  /** I modelli che possono rispondere davvero. Luna conta solo se c'è un computer, e se su quel computer c'è Codex. */
  pronti() {
    return this.cervelli().filter(
      c => c.acceso && (c.id !== LUNA || (telefono ? this.nodi.length > 0 : this.pc?.codex?.ce !== false)),
    );
  }
  async interpreta(s: Segnale) {
    if (this.invii.some(i => i.segnale === s.id)) return;
    const id = nuovoId();
    this.invii.push({
      id,
      testo: domandaSegnale(s),
      titolo: s.titolo,
      segnale: s.id,
      periodo: s.periodo,
      foto: [],
      oraFoto: [],
      giorno: giornoDi(new Date()),
      creato: Date.now(),
      stato: 'coda',
    });
    await this.salvaInvii();
    if (this.viaChat('domande')) return this.inviaAllaChat(id);
    void this.smaltisci();
  }
  /** Solo se lo si è acceso, e di rado: una domanda ogni tre giorni, sul segnale incerto più importante che non è ancora stato letto. */
  private async interpretaDaSolo() {
    if (this.pref.interpreta !== true || !this.perApi('domande') || this.invii.length) return;
    const u = (await leggiCosa<number>('interpretato')) ?? 0;
    if (Date.now() - u < 3 * 864e5) return;
    const s = daMostrare(this.a, this.segnali()).find(x => !x.certo);
    if (!s) return;
    await salvaCosa('interpretato', Date.now());
    await this.interpreta(s);
  }
  // ---- etichette ----
  /** I valori di una confezione che nessun archivio conosce: li legge il modello dalla foto, e il codice a barre li ricorda. */
  /** I valori che la confezione non dice. Si chiedono solo quelli: ciò che è scritto non si tocca. */
  async stimaMancanti(nome: string, per100: Valori): Promise<Valori> {
    const chieste = mancantiDi(per100);
    if (!chieste.length) return {};
    const x = await this.chiedi({
      sistema: SISTEMA_MANCANTI,
      testo: `PRODOTTO: ${nome}\nVALORI NOTI PER 100 g: ${JSON.stringify(per100)}\nDA STIMARE: ${chieste.join(', ')}`,
      immagini: [],
    });
    return stimeDa(trovaJson(x.testo), chieste);
  }
  /** Lo fa da sola dopo un codice a barre, in silenzio: altrimenti vitamine e minerali sembrerebbero mancare nella dieta. */
  private async riempi(id: string) {
    const d = this.a.prendi('alimento', id)?.d;
    if (!d || !this.puoChiedere() || mancantiDi(d.per100).length < 4 || d.per100.energia_kcal == null) return;
    try {
      const v = await this.stimaMancanti(d.nome, d.per100);
      const ora = this.a.prendi('alimento', id)?.d;
      const k = Object.keys(v) as Nutriente[];
      if (!ora || !k.length) return;
      const per100 = { ...v, ...ora.per100 };
      await this.metti('alimento', id, { ...ora, per100, stimati: k });
      for (const p of this.a.tutte('pasto'))
        if (p.d.voci.some(x => x.alimento === id))
          await this.pasto(p.id, {
            voci: p.d.voci.map(x => (x.alimento === id ? { ...x, per100: { ...v, ...x.per100 } } : x)),
          });
    } catch {
      /* resta com'è: si può sempre chiedere dalla scheda dell'alimento */
    }
  }
  /** I pasti di un altro giorno, uguali, in oggi. */
  async copiaGiorno(da: string) {
    const oggi = giornoDi(new Date()),
      ora = oraDi(new Date());
    const righe = this.a.pastiDel(da).map(({ d }): Riga => ({
      t: 'pasto',
      id: nuovoId(),
      agg: Date.now(),
      d: {
        ...d,
        giorno: oggi,
        ora: d.ora > ora ? ora : d.ora,
        fonte: { tipo: 'ripetuto' },
        domanda: null,
        foto: undefined,
        creato: Date.now(),
      },
    }));
    if (!righe.length) return;
    await this.scrivi(righe);
    vibra(12);
    this.mostra(
      righe.map(r => r.id),
      true,
    );
    this.di(righe.length === 1 ? 'Copiato in oggi' : `${righe.length} pasti copiati in oggi`, {
      nome: 'Annulla',
      fai: () => void this.scrivi(righe.map(r => this.rimessa(r, true))),
    });
  }
  /** Il margine sul consumo. Con un provider lo chiede da sola quando il numero è nuovo; con la chat parte dal pulsante. */
  async stimaMargine() {
    const testo = messaggioMargine(this.a);
    if (!this.perApi('domande')) {
      const tutto = `${SISTEMA_MARGINE}\n\n${testo}`;
      if (telefono) await nativo('condividi', { testo: tutto, foto: [] });
      else {
        await copia(tutto);
        this.di('Copiato: incollalo nella tua chat, poi torna qui e incolla la risposta');
      }
      return;
    }
    const x = await this.chiedi({ sistema: SISTEMA_MARGINE, testo, immagini: [] });
    const e = applica(this.a, leggi(trovaJson(x.testo)), { fonte: { tipo: x.motore } });
    if (!e.righe.some(r => r.t === 'margine'))
      throw new Error('Il modello non ha dato un margine che torna con il numero.');
    await this.scrivi(e.righe.filter(r => r.t === 'margine'));
  }
  async leggiEtichetta(foto: Blob, codice: string) {
    const ids = await prendiScontrino(foto);
    try {
      const immagini = [];
      for (const id of ids) {
        const b = await leggiFoto(id);
        if (b) immagini.push({ mime: 'image/jpeg', b64: await inB64(b) });
      }
      const x = await this.chiedi({
        sistema: SISTEMA_ETICHETTA,
        testo: codice ? `Codice a barre: ${codice}` : 'Leggi la tabella.',
        immagini,
      });
      return etichettaDa(trovaJson(x.testo), codice);
    } finally {
      await buttaFoto(ids);
    }
  }
  private salvaInvii() {
    this.cambia();
    if (telefono)
      void nativo('coda', { n: this.invii.filter(i => i.stato === 'coda' || i.stato === 'capisco').length }).catch(
        () => {},
      );
    return salvaCosa('invii', this.invii);
  }
  async scartaInvio(id: string) {
    const i = this.invii.find(x => x.id === id);
    if (i?.spesa) await buttaFoto(i.foto);
    this.invii = this.invii.filter(i => i.id !== id);
    await this.salvaInvii();
  }
  /** Porta il pasto in un'altra chat: con le foto si apre la condivisione di Android, altrimenti si copia. */
  async portaAltrove(id: string) {
    const i = this.invii.find(x => x.id === id);
    if (!i) return;
    const manda = async (testo: string) => {
      if (telefono) await nativo('condividi', { testo, foto: [] });
      else {
        await copia(testo);
        this.di('Copiato: incollalo nella tua chat');
      }
    };
    // Una domanda non torna indietro come pasto: si porta di là con i dati che servono, e la risposta si legge lì.
    if (!i.periodo && !i.spesa && !i.pastoId && !i.foto.length && (/\?\s*$/.test(i.testo) || !!i.titolo)) {
      const dati = messaggio(this.a, { testo: i.testo, giornoMostrato: i.giorno });
      await this.scartaInvio(id);
      return manda(
        `Sono i dati del mio diario alimentare. Rispondi a parole alla domanda in fondo, con i miei numeri, in modo breve e senza giudizi.\n\n${dati}`,
      );
    }
    if (i.periodo) {
      const q = Math.round((dataDi(i.periodo.a).getTime() - dataDi(i.periodo.da).getTime()) / 864e5) + 1;
      const dati = datiPerAnalisi(this.a, q, undefined, i.periodo.a);
      const domanda = i.segnale ? segnali(this.a).find(x => x.id === i.segnale) : undefined;
      await this.scartaInvio(id);
      if (i.segnale) await this.letto(i.segnale);
      return manda(
        domanda
          ? `${dati}\n\nLA MIA DOMANDA\nUna regola automatica ha notato: «${domanda.titolo}». ${domanda.fatti} Qual è la spiegazione più probabile, quale l'alternativa, e che cosa potrei segnare per distinguerle?`
          : `${dati}\n\nLA MIA DOMANDA\n${DOMANDA_PERIODO}`,
      );
    }
    const corr = i.pastoId ? this.a.prendi('pasto', i.pastoId)?.d : undefined;
    const testo = i.spesa
      ? `${promptScontrino()}\n\nEcco lo scontrino${i.foto.length > 1 ? ', a pezzi dall’alto in basso' : ''}. ${i.testo}`.trim()
      : `${this.prompt()}\n\n${corr ? `Questo pasto è già registrato:\n${JSON.stringify({ ciba: 2, pasti: [esporta(corr, corr.voci)] })}\n\nCorreggilo così e rimanda il JSON intero: ${i.testo}` : `Ecco il pasto: ${i.testo || 'guarda la foto'}`}`;
    if (telefono) {
      const foto = [];
      for (const f of i.foto) {
        const b = await leggiFoto(f);
        if (b) foto.push(await inB64(b));
      }
      await nativo('condividi', { testo, foto });
    } else {
      await copia(testo);
      this.di('Copiato: incollalo in una chat, poi torna qui con la risposta');
    }
    i.stato = 'altrove';
    i.portato = Date.now();
    i.errore = undefined;
    await this.salvaInvii();
  }
  /** In modalità chat ogni messaggio parte subito verso la chat, e qui resta la scheda per incollare la risposta. */
  private async inviaAllaChat(id: string) {
    const i = this.invii.find(x => x.id === id);
    // Due tocchi di fila aprirebbero due volte la condivisione.
    if (!i || this.versoLaChat.has(id)) return;
    this.versoLaChat.add(id);
    i.chat = true;
    try {
      await this.portaAltrove(i.id);
    } catch {
      // Resta fermo e lo dice: se passasse da solo al provider farebbe il contrario di quello che ha scelto.
      Object.assign(i, { stato: 'fermo', errore: 'Non è ancora arrivato alla tua chat.' });
      await this.salvaInvii();
    } finally {
      this.versoLaChat.delete(id);
    }
  }
  prompt() {
    return promptEsterno(this.pref.promptAlimenti ? this.a : undefined, this.pref.bilancia);
  }
  async riprova(id: string) {
    const i = this.invii.find(x => x.id === id);
    if (i) {
      // Si riprova da dove si era fermato: se doveva andare alla chat, ci va.
      if (!this.puoChiedere() || (i.chat && i.stato === 'fermo')) return this.inviaAllaChat(id);
      i.stato = 'coda';
      i.riprova = undefined;
      // «Fallo capire a Ciba» è una scelta: da qui in poi risponde il provider.
      if (this.puoChiedere()) i.chat = undefined;
      await this.salvaInvii();
      void this.smaltisci();
    }
  }
  /** Uno alla volta, così ogni messaggio vede già quello che è stato capito prima. */
  private smaltisci(): Promise<void> {
    return (this.inCoda ??= this.smaltisciOra().finally(() => {
      this.inCoda = null;
      // Senza un provider nessuno svuota la coda: richiamarsi qui vorrebbe dire non fermarsi più.
      if (!this.inChat() && this.invii.some(i => i.stato === 'coda' && !i.chat && (i.riprova ?? 0) <= Date.now()))
        void this.smaltisci();
    }));
  }
  private async smaltisciOra() {
    if (this.inChat()) {
      // Quello che era in attesa di un modello non deve restare lì senza che nessuno lo dica.
      const fermi = this.invii.filter(i => i.stato === 'coda');
      for (const i of fermi) Object.assign(i, { stato: 'fermo', errore: 'Non è ancora arrivato alla tua chat.' });
      if (fermi.length) await this.salvaInvii();
      return;
    }
    if (this.lavora) return;
    this.lavora = true;
    const tabella = await this.tabella().catch(() => undefined);
    try {
      for (;;) {
        const i = this.invii.find(x => x.stato === 'coda' && !x.chat && (x.riprova ?? 0) <= Date.now());
        if (!i) break;
        i.stato = 'capisco';
        i.errore = undefined;
        await this.salvaInvii();
        try {
          const immagini = [];
          for (const f of i.foto) {
            const b = await leggiFoto(f);
            if (b) immagini.push({ mime: 'image/jpeg', b64: await inB64(b) });
          }
          const r: Richiesta = i.spesa
            ? { sistema: SISTEMA_SPESA, testo: messaggioSpesa(this.a, i.testo, immagini.length), immagini }
            : {
                sistema: SISTEMA,
                testo: messaggio(this.a, {
                  testo: i.testo,
                  giornoMostrato: i.giorno,
                  oraFoto: i.oraFoto,
                  bilancia: this.pref.bilancia,
                  pastoId: i.pastoId,
                  periodo: i.periodo,
                }),
                immagini,
              };
          let x = await this.chiedi(r);
          let l;
          try {
            l = leggi(trovaJson(x.testo));
          } catch {
            x = await this.chiedi({
              ...r,
              testo: `${r.testo}\n\n(La risposta di prima non era un JSON valido: rispondi solo con il JSON.)`,
            });
            l = leggi(trovaJson(x.testo));
          }
          // Chi fa una domanda non sta scrivendo nel diario: si tiene la risposta, non le azioni. E una foto senza parole non cancella e non cambia obiettivi.
          if (i.periodo || i.segnale) l = { ...l, azioni: [] };
          else if (i.foto.length && !i.testo.trim())
            l = { ...l, azioni: l.azioni.filter(z => !['elimina', 'obiettivo', 'ricorda'].includes(z.tipo)) };
          if (i.spesa) {
            const dice = l.risposta;
            l = { azioni: l.azioni.filter(z => z.tipo === 'comprato'), proposte: [] };
            if (!l.azioni.length) throw new ErroreMotore('altro', dice || 'Non ci leggo niente da mangiare.');
          }
          const e = applica(this.a, l, {
            fonte: { tipo: x.motore, modello: x.modello, ...(x.nome ? { nome: x.nome } : {}) },
            testo: i.testo || undefined,
            foto: i.foto.length && !i.spesa ? i.foto : undefined,
            domanda: i.titolo ?? i.testo,
            seme: i.id,
            tabella,
          });
          await this.arrivato(e);
          if (i.segnale) await this.letto(i.segnale);
          this.invii = this.invii.filter(z => z !== i);
          await this.salvaInvii();
          // Uno scontrino letto non serve più, anche se è passato dalla casella dei pasti.
          if (i.spesa) await buttaFoto(i.foto);
          else if (i.foto.length && !e.pasti.length && l.azioni.some(z => z.tipo === 'comprato')) {
            await this.scrivi(
              i.foto.flatMap(f => {
                const c = this.a.prendi('foto', f);
                return c ? [{ ...c, via: true, agg: Math.max(Date.now(), c.agg + 1) }] : [];
              }),
            );
            await buttaFoto(i.foto);
          }
        } catch (e) {
          const m =
            e instanceof ErroreMotore
              ? e
              : e instanceof ErroreJson
                ? new ErroreMotore('formato', 'La risposta non era leggibile.')
                : new ErroreMotore('altro', (e as Error).message);
          i.errore = m.message;
          i.causa = m.causa;
          const attende = ['rete', 'quota', 'assente'].includes(m.causa);
          i.stato = attende ? 'coda' : 'fermo';
          i.riprova = attende ? (m.riprova ?? Date.now() + 40_000) : undefined;
          await this.salvaInvii();
          if (!attende && telefono && (this.inSfondo || document.hidden))
            void nativo('avvisa', {
              id: i.id,
              titolo: 'Un messaggio aspetta te',
              testo: `«${(i.titolo ?? i.testo ?? 'Foto').slice(0, 80)}»: ${m.message}`,
            }).catch(() => {});
          if (attende)
            for (const z of this.invii) if (z.stato === 'coda') z.riprova = Math.max(z.riprova ?? 0, i.riprova!);
        }
      }
    } finally {
      this.lavora = false;
    }
  }
  private mostra(ids: string[], sempre: boolean) {
    const p = ids[0] && this.a.prendi('pasto', ids[0]);
    if (!p) return;
    this.ultimoArrivo = ids;
    this.arrivo = { id: ids[0], giorno: p.d.giorno, sempre };
    this.cambia();
    setTimeout(() => {
      if (this.ultimoArrivo === ids) {
        this.ultimoArrivo = [];
        this.cambia();
      }
    }, 3000);
  }
  private async arrivato(e: Esito, sempre = false) {
    await this.scrivi(e.righe);
    void this.avvisa(e);
    vibra(14);
    this.mostra(e.pasti, sempre);
    const soloBere = !e.pasti.length ? e.righe.find((r): r is Riga<'sorso'> => r.t === 'sorso' && !r.via) : undefined;
    if (soloBere && sempre) {
      // Chi segna una bevanda la vuole vedere, anche se aveva detto di no.
      const k = soloBere.d.caffeina_mg ? 'segnaCaffe' : 'segnaAcqua';
      if (this.pref[k] === false) await this.preferenze({ [k]: true });
      this.arrivo = { id: 'bere', giorno: soloBere.d.giorno, sempre };
      this.cambia();
    }
    const nuovi = e.righe.filter(r => r.t !== 'alimento' && r.t !== 'nota' && r.t !== 'avanzo' && r.t !== 'margine');
    if (!nuovi.length) return;
    const presi = nuovi.filter((r): r is Riga<'dispensa'> => r.t === 'dispensa' && !r.via);
    // Letto dallo scontrino: quelle cose non sono più da comprare.
    if (presi.length)
      await this.scrivi(
        giaComprate(
          this.a,
          presi.map(r => r.d.nome),
        ),
      );
    if (sempre && presi.length && nuovi.every(r => r.t === 'dispensa')) {
      // Chi incolla una spesa la vuole vedere, anche se aveva spento la pagina.
      if (!this.conSpesa()) {
        await this.preferenze({ spesa: true });
        this.di('Ho acceso la pagina Spesa: è lì che l’ho messo');
      }
      this.arrivo = { id: 'spesa', giorno: giornoDi(new Date()), sempre };
      this.cambia();
    }
    if (presi.length > 1 && nuovi.every(r => r.t === 'dispensa')) {
      this.di(this.detto(presi, e.rifatto), { nome: 'Annulla', fai: () => void this.scrivi(annulla(e)) });
      return;
    }
    const nomi: Record<string, (r: Riga) => string> = {
      pasto: r => {
        if (r.via) return 'Pasto tolto';
        const d = (r as Riga<'pasto'>).d;
        const k = somma(d.voci).valori.energia_kcal;
        return `${d.titolo}${k ? `, ${Math.round(k / 10) * 10} kcal` : ''}${d.giorno === giornoDi(new Date()) ? '' : `, ${new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' }).format(dataDi(d.giorno))}`}`;
      },
      peso: r => `Peso ${String((r as Riga<'peso'>).d.kg).replace('.', ',')} kg`,
      attivita: r => (r as Riga<'attivita'>).d.nome,
      sorso: r => {
        const d = (r as Riga<'sorso'>).d;
        return `${tn(d.nome)}${d.caffeina_mg ? `, ${d.caffeina_mg} mg di caffeina` : d.ml ? `, ${Math.round(d.ml)} ml` : ''}`;
      },
      ricordo: r => `Me lo ricordo: ${(r as Riga<'ricordo'>).d.testo}`,
      profilo: () => 'Obiettivo aggiornato',
      dispensa: r =>
        r.via || (r as Riga<'dispensa'>).d.finito
          ? `${(r as Riga<'dispensa'>).d.nome}: finito`
          : `In casa: ${(r as Riga<'dispensa'>).d.nome.toLowerCase()}`,
    };
    this.di(
      nuovi.length > 3
        ? `${nuovi.length} cose aggiunte`
        : nuovi
            .map(r => nomi[r.t]?.(r) ?? '')
            .filter(Boolean)
            .join(' · '),
      { nome: 'Annulla', fai: () => void this.scrivi(annulla(e)) },
    );
  }
  /** «12 cose, 23,40 €». Se la spesa è vecchia lo dice: in casa non c'è più, ma i prezzi servono lo stesso. */
  private detto(l: Riga<'dispensa'>[], rifatto?: boolean): string {
    const tot = l.reduce((s, r) => s + (r.d.prezzo ?? 0), 0);
    const euro = tot ? `, ${tot.toFixed(2).replace('.', ',')} €` : '';
    const oggi = dataDi(giornoDi(new Date())).getTime();
    const vive = l.filter(r => (oggi - dataDi(r.d.giorno).getTime()) / 864e5 < r.d.dura).length;
    return `${rifatto ? 'Scontrino già letto, aggiornato: ' : ''}${l.length} cose${euro}${vive ? '' : '. È una spesa vecchia: tengo solo i prezzi'}`;
  }
  /** Se non stai guardando l'app il risultato arriva come notifica, e da lì si annulla, si risponde o si corregge. */
  private async avvisa(e: Esito) {
    if (!telefono || !(this.inSfondo || document.hidden)) return;
    const p = e.pasti[0] && this.a.prendi('pasto', e.pasti[0]);
    const nota = e.nota ? this.a.prendi('nota', e.nota) : undefined;
    if (
      !p &&
      !nota?.d.risposta &&
      !e.righe.some(r => r.t === 'sorso' || r.t === 'peso' || r.t === 'attivita' || r.t === 'dispensa')
    )
      return;
    const id = nuovoId();
    const annulli = Object.entries((await leggiCosa<Record<string, Riga[]>>('annulli')) ?? {}).slice(-29);
    await salvaCosa('annulli', Object.fromEntries([...annulli, [id, e.prima]]));
    const nf = new Intl.NumberFormat('it-IT', { useGrouping: 'always' });
    const t = (x: number) => nf.format(Math.round(x / 10) * 10);
    const presi = e.righe.filter((r): r is Riga<'dispensa'> => r.t === 'dispensa' && !r.via && !r.d.finito);
    if (!p && presi.length > 1) {
      await nativo('avvisa', {
        id,
        pasto: 'spesa',
        titolo: 'Spesa letta',
        testo: `${this.detto(presi, e.rifatto)}.`,
        annulla: true,
      }).catch(() => {});
      return;
    }
    if (!p) {
      const s = e.righe.find((r): r is Riga<'sorso'> => r.t === 'sorso');
      await nativo('avvisa', {
        id,
        titolo: nota?.d.risposta ? 'Ciba' : s ? s.d.nome : 'Segnato',
        testo:
          nota?.d.risposta ||
          (s
            ? [s.d.ml && `${s.d.ml} ml`, s.d.caffeina_mg && `${s.d.caffeina_mg} mg di caffeina`]
                .filter(Boolean)
                .join(', ')
            : 'È nel diario'),
        annulla: !nota?.d.risposta,
      }).catch(() => {});
      return;
    }
    const v = somma(p.d.voci).valori;
    const tot = somma(this.a.pastiDel(p.d.giorno).flatMap(x => x.d.voci)).valori.energia_kcal ?? 0;
    const ob = obiettivo(this.a, p.d.giorno).energia;
    const altri = e.pasti.length > 1 ? `e altri ${e.pasti.length - 1}. ` : '';
    await nativo('avvisa', {
      id,
      pasto: p.id,
      titolo: `${p.d.titolo}, ${t(v.energia_kcal ?? 0)} kcal`,
      testo:
        p.d.domanda?.testo ??
        `${altri}${Math.round(v.proteine_g ?? 0)} g di proteine. ${p.d.giorno === giornoDi(new Date()) ? 'Oggi' : 'Quel giorno'} ${t(tot)}${ob ? ` di ${t(ob)}` : ''} kcal.`,
      opzioni: p.d.domanda?.opzioni ?? [],
      annulla: true,
      correggi: true,
    }).catch(() => {});
  }
  /** JSON incollato, condiviso o da file. Se mancano i valori ci pensa il cervello. */
  /** `perInvio`: la scheda da cui si è toccato «Incolla la risposta». Senza, vale l'ultima portata in una chat. */
  async importa(testo: string, anche = false, spesa = false, perInvio?: string): Promise<number> {
    if (ePrompt(testo))
      throw new ErroreJson('Questo è ancora il prompt: incollalo in una chat, poi copia la sua risposta.');
    // È la risposta a un pasto portato in un'altra chat? Allora prende il suo testo, le foto e il giorno, e quello esce dalla coda.
    // Una spesa risponde solo a uno scontrino, un pasto solo a un pasto: altrimenti uno farebbe sparire l'altro.
    const letto = leggi(trovaJson(testo), new Date(), spesa);
    const pensata = letto.azioni.find(z => z.tipo === 'da_comprare');
    if (pensata) {
      await this.prendiPensata(pensata);
      return 1;
    }
    const soloSpesa = letto.azioni.length > 0 && letto.azioni.every(z => z.tipo === 'comprato');
    const suo = this.invii.find(i => i.id === perInvio && i.stato !== 'capisco' && !!i.spesa === soloSpesa);
    const inv =
      suo ??
      this.invii
        .filter(i => i.stato === 'altrove' && !!i.spesa === soloSpesa)
        .sort((x, y) => (y.portato ?? 0) - (x.portato ?? 0))[0];
    const scatto = inv?.oraFoto.find(x => !!x);
    const quando = !inv
      ? new Date()
      : scatto
        ? new Date(scatto)
        : inv.giorno === giornoDi(new Date(inv.creato))
          ? new Date(inv.creato)
          : dataDi(inv.giorno);
    const l = inv && !inv.spesa ? leggi(trovaJson(testo), quando) : letto;
    // Chi segue istruzioni vecchie non mette il numero, e i pasti arrivano senza margine.
    if (!soloSpesa && l.azioni.some(z => z.tipo === 'pasto')) {
      const q = trovaJson(testo) as { istruzioni?: unknown };
      const vecchie =
        q.istruzioni != null
          ? Number(q.istruzioni) < ISTRUZIONI
          : !l.azioni.some(z => z.tipo === 'pasto' && z.pasto.margine);
      if (vecchie !== !!this.pref.istruzioniVecchie) await this.preferenze({ istruzioniVecchie: vecchie });
    }
    // Era la correzione di un pasto già segnato: la risposta lo sostituisce, non ne aggiunge un altro.
    if (inv?.pastoId && this.a.prendi('pasto', inv.pastoId))
      l.azioni = l.azioni.map((z, i) => {
        if (z.tipo !== 'pasto' || l.azioni.findIndex(y => y.tipo === 'pasto') !== i) return z;
        const { giorno: _g, ora: _o, momento: _m, ...pasto } = z.pasto;
        return { tipo: 'correggi' as const, id: inv.pastoId!, pasto };
      });
    // Lo stesso testo incollato due volte non raddoppia niente: si mostra quello che c'è già.
    const h = impronta(testo);
    const visti = ((await leggiCosa<{ h: string; ids: string[]; t: number }[]>('importati')) ?? []).filter(
      x => Date.now() - x.t < 36 * 36e5,
    );
    const gia = visti.find(
      x =>
        x.h === h &&
        x.ids.some(k => {
          const r = this.a.righe.get(k);
          return r && !r.via;
        }),
    );
    if (gia && !anche) {
      const p = gia.ids.filter(k => k.startsWith('pasto/')).map(k => k.slice(6));
      if (p.length) this.mostra(p, true);
      this.di('Questo l’hai già aggiunto', {
        nome: 'Aggiungi di nuovo',
        fai: () => void this.importa(testo, true, spesa, perInvio),
      });
      return 0;
    }
    if (senzaValori(l, this.a) && !this.perApi('pasti'))
      throw new ErroreJson(
        'In questa risposta mancano i valori: chiedi alla chat di rimandare il JSON completo, con per_100g.',
      );
    if (senzaValori(l, this.a)) {
      this.invii.push({
        id: nuovoId(),
        testo: `Registra questi pasti:\n${testo}`,
        foto: [],
        oraFoto: [],
        giorno: giornoDi(new Date()),
        creato: Date.now(),
        stato: 'coda',
      });
      await this.salvaInvii();
      void this.smaltisci();
      return 0;
    }
    const e = applica(this.a, l, {
      fonte: { tipo: 'json' },
      tabella: await this.tabella().catch(() => undefined),
      testo: inv?.testo || undefined,
      foto: inv?.foto.length && !inv.spesa ? inv.foto : undefined,
    });
    if (inv && e.righe.length) await this.scartaInvio(inv.id);
    await this.arrivato(e, true);
    this.completa(e);
    await salvaCosa('importati', [
      ...visti,
      { h, ids: e.righe.filter(r => r.t !== 'alimento').map(r => `${r.t}/${r.id}`), t: Date.now() },
    ]);
    return e.righe.length;
  }
  /** Quello che c'era è già salvato; quello che manca lo stima il modello, quando risponde. */
  private completa(e: Esito) {
    if (!this.perApi('pasti')) return;
    const oggi = giornoDi(new Date());
    const nuovo = (x: Partial<Invio>) =>
      this.invii.push({
        id: nuovoId(),
        testo: '',
        foto: [],
        oraFoto: [],
        giorno: oggi,
        creato: Date.now(),
        stato: 'coda',
        ...x,
      });
    for (const m of e.mancanti.filter(x => x.t === 'pasto'))
      nuovo({
        pastoId: m.id,
        mostra: 'Stimo i valori che mancano',
        testo: `Completa questo pasto senza cambiare quello che c'è già: mancano i valori di ${m.dice}. Se un peso non era indicato, stimalo.`,
      });
    const b = e.mancanti.filter(x => x.t === 'sorso');
    if (b.length)
      nuovo({
        mostra: b.map(x => x.nome).join(', '),
        testo: `Completa queste bevande già salvate, una "correggi_bere" per ciascuna:\n${b.map(x => `- id ${x.id}: ${x.nome}${this.a.prendi('sorso', x.id)?.d.ml ? `, ${this.a.prendi('sorso', x.id)!.d.ml} ml` : ''}; manca ${x.dice}`).join('\n')}`,
      });
    if (e.mancanti.length) {
      void this.salvaInvii();
      void this.smaltisci();
    }
  }
  async ripeti(p: Pasto, giorno: string, momento?: Momento, alle?: string) {
    const id = nuovoId();
    const ora = alle ?? oraDi(new Date());
    await this.metti('pasto', id, {
      ...p,
      giorno,
      ora: alle || giorno === giornoDi(new Date()) ? ora : p.ora,
      momento: momento ?? (giorno === giornoDi(new Date()) ? momentoDa(ora) : p.momento),
      fonte: { tipo: 'ripetuto' },
      domanda: null,
      foto: undefined,
      creato: Date.now(),
    });
    vibra(12);
    this.mostra([id], true);
    this.di(p.titolo, { nome: 'Annulla', fai: () => void this.togli('pasto', id, p.titolo) });
  }
  /** I giorni in cui questa cosa si segna da sola. Nessun giorno: smette. */
  async ripete(t: 'pasto' | 'sorso', id: string, giorni: number[]) {
    const k = radiceRip(id);
    const c = this.a.righe.get(`ripete/${k}`) as Riga<'ripete'> | undefined;
    const p = t === 'pasto' ? this.a.prendi('pasto', id)?.d : undefined,
      s = t === 'sorso' ? this.a.prendi('sorso', id)?.d : undefined;
    const agg = Math.max(Date.now(), (c?.agg ?? 0) + 1);
    vibra(6);
    if (!giorni.length) {
      if (c) await this.scrivi([{ ...c, via: true, agg }]);
      return;
    }
    const oggi = giornoDi(new Date());
    const dal = c && !c.via ? c.d.dal : /* oggi l'hai già segnato tu */ spostaGiorno(oggi, 1);
    const d = p
      ? { titolo: p.titolo, ora: p.ora, momento: p.momento, voci: p.voci }
      : s
        ? { titolo: s.nome, ora: s.ora, ml: s.ml, caffeina_mg: s.caffeina_mg }
        : c?.d;
    if (d) await this.scrivi([{ t: 'ripete', id: k, agg, d: { ...d, giorni: giorni.slice().sort(), dal } }]);
  }
  /** Quante porzioni di questo pasto restano pronte. */
  async avanza(id: string, porzioni: number) {
    const p = this.a.prendi('pasto', id)?.d,
      c = this.a.prendi('avanzo', id)?.d;
    if (!p) return;
    vibra(5);
    await this.metti('avanzo', id, {
      titolo: p.titolo,
      voci: p.voci,
      giorno: c?.giorno ?? p.giorno,
      dura: c?.dura ?? 4,
      porzioni: Math.max(0, Math.min(12, porzioni)),
    });
  }
  async mangiaAvanzo(id: string) {
    const x = avanzi(this.a).find(y => y.id === id);
    if (!x) return;
    const pid = nuovoId(),
      ora = oraDi(new Date()),
      oggi = giornoDi(new Date());
    // Insieme, o niente: se l'app si chiude in mezzo non sparisce una porzione senza il suo pasto.
    const c = this.a.prendi('avanzo', id);
    const agg = Math.max(Date.now(), (c?.agg ?? 0) + 1);
    await this.scrivi([
      { t: 'avanzo', id, agg, d: { ...x.d, porzioni: x.d.porzioni - 1 } },
      {
        t: 'pasto',
        id: pid,
        agg,
        d: {
          giorno: oggi,
          ora,
          momento: momentoDa(ora),
          titolo: x.d.titolo,
          voci: x.d.voci,
          fonte: { tipo: 'ripetuto' },
          domanda: null,
          creato: Date.now(),
        },
      },
    ]);
    vibra(12);
    this.mostra([pid], true);
    const n = x.d.porzioni - 1;
    this.di(`${x.d.titolo}. ${n ? (n === 1 ? 'Ne resta una' : `Ne restano ${n}`) : 'Era l’ultima'}`, {
      nome: 'Annulla',
      fai: () => {
        const p = this.a.prendi('pasto', pid);
        if (p) void this.scrivi([{ ...p, via: true, agg: Math.max(Date.now(), p.agg + 1) }]);
        void this.metti('avanzo', id, x.d);
      },
    });
  }
  /** Un tocco: acqua o caffè, senza modello e senza farne un pasto. */
  async bevi(b: { nome: string; ml: number; caffeina_mg?: number }, giorno: string) {
    const id = nuovoId();
    await this.metti('sorso', id, {
      giorno,
      ora: giorno === giornoDi(new Date()) ? oraDi(new Date()) : '12:00',
      nome: b.nome,
      ml: b.ml,
      ...(b.caffeina_mg ? { caffeina_mg: b.caffeina_mg } : {}),
    });
    vibra(10);
    await this.preferenze(b.caffeina_mg ? { caffe: b.nome } : { acqua: b.ml });
    this.di(`${tn(b.nome)}, ${b.caffeina_mg ? `${b.caffeina_mg} mg di caffeina` : `${b.ml} ml`}`, {
      nome: 'Annulla',
      fai: () => {
        const c = this.a.prendi('sorso', id);
        if (c) void this.scrivi([{ ...c, via: true, agg: Math.max(Date.now(), c.agg + 1) }]);
      },
    });
  }
  /** Il totale di acqua o caffeina, portato dove si è lasciato il dito. */
  async regola(c: CosaBevi, meta: number, giorno: string) {
    const adesso = Date.now();
    const l = regolaBere(
      this.a,
      giorno,
      c,
      meta,
      giorno === giornoDi(new Date()) ? oraDi(new Date()) : '12:00',
      adesso,
    );
    if (!l.length) return;
    const prima = l.map(r => this.a.righe.get(`sorso/${r.id}`));
    await this.scrivi(l);
    vibra(10);
    this.di(c === 'acqua' ? `Bevuti ${meta} ml` : `Caffeina ${meta} mg`, {
      nome: 'Annulla',
      fai: () =>
        void this.scrivi(
          l.map((r, i) => {
            const agg = Math.max(Date.now(), r.agg + 1);
            return (prima[i] ? { ...prima[i], agg } : { ...r, via: true, agg }) as Riga;
          }),
        ),
    });
  }
  /** Un prodotto letto dal codice a barre: entra nel pasto appena segnato, se è dello stesso momento, altrimenti ne fa uno. */
  async mangiaProdotto(id: string, d: Alimento, grammi: number, giorno: string) {
    await this.metti('alimento', id, d);
    void this.riempi(id);
    const ora = giorno === giornoDi(new Date()) ? oraDi(new Date()) : '12:00';
    const momento = momentoDa(ora);
    const min = (o: string) => Number(o.slice(0, 2)) * 60 + Number(o.slice(3, 5));
    const voce: Voce = {
      nome: d.nome,
      alimento: id,
      grammi,
      come: 'etichetta',
      ...(d.bevanda ? { bevanda: true } : {}),
      per100: d.per100,
    };
    const c = this.a
      .pastiDel(giorno)
      .filter(p => p.d.momento === momento && Math.abs(min(ora) - min(p.d.ora)) <= 45)
      .at(-1);
    const pid = c?.id ?? nuovoId();
    await this.metti(
      'pasto',
      pid,
      c
        ? {
            ...c.d,
            voci: [...c.d.voci, voce],
            margine: margineDopo(c.d.margine, c.d.voci, [...c.d.voci, voce]),
            margini: marginiDopo(c.d.margini, c.d.voci, [...c.d.voci, voce]),
          }
        : { giorno, ora, momento, titolo: d.nome, voci: [voce], fonte: { tipo: 'mano' }, creato: Date.now() },
    );
    vibra(12);
    this.mostra([pid], true);
    this.di(c ? `${d.nome}: aggiunto a ${c.d.titolo}` : d.nome, {
      nome: 'Annulla',
      fai: () => {
        if (c) void this.pasto(pid, { voci: c.d.voci, margine: c.d.margine, margini: c.d.margini });
        else void this.togli('pasto', pid, d.nome);
      },
    });
  }
  /** Una cosa comprata. Non serve dire quanta: si suppone una confezione, e fra qualche giorno sparisce da sola. */
  async compra(cose: { nome: string; grammi?: number }[]) {
    const oggi = giornoDi(new Date()),
      ora = oraDi(new Date()),
      agg = Date.now();
    const righe = cose.map(c => ({ t: 'dispensa' as const, id: nuovoId(), agg, d: compra(c.nome, oggi, ora, c) }));
    await this.scrivi([
      ...righe,
      ...giaComprate(
        this.a,
        cose.map(c => c.nome),
      ),
    ]);
    vibra(10);
    this.di(
      righe.length === 1 ? `In casa: ${tn(righe[0].d.nome).toLowerCase()}` : `In casa altre ${righe.length} cose`,
      {
        nome: 'Annulla',
        fai: () => void this.scrivi(righe.map(r => this.rimessa(r, true))),
      },
    );
  }
  // ---- la lista della spesa ----
  async inLista(cose: { nome: string; grammi?: number; perche?: string }[]) {
    const righe = aggiungiALista(this.a, cose);
    if (!righe.length) return this.di('È già nella lista');
    vibra(10);
    await this.scrivi(righe);
  }
  async spunta(id: string) {
    const c = this.a.prendi('lista', id);
    if (!c) return;
    vibra(c.d.preso ? 5 : 12);
    await this.metti('lista', id, { ...c.d, preso: !c.d.preso });
  }
  viaDallaLista(id: string) {
    const c = this.a.prendi('lista', id);
    return this.togli('lista', id, c?.d.nome ?? 'Voce');
  }
  async finitaLaSpesa() {
    const adesso = new Date();
    const l = dalCarrello(this.a, nuovoId, giornoDi(adesso), oraDi(adesso));
    if (!l.length) return;
    const prima = l.map(r => this.a.righe.get(`${r.t}/${r.id}`));
    await this.scrivi(l);
    vibra(16);
    const n = l.length / 2;
    this.di(n === 1 ? 'Una cosa in casa' : `${n} cose in casa`, {
      nome: 'Annulla',
      fai: () =>
        void this.scrivi(
          l.map((r, i) => ({ ...(prima[i] ?? { ...r, via: true }), agg: Math.max(Date.now(), r.agg + 1) }) as Riga),
        ),
    });
  }
  /** Finito: esce da «in casa», ma prezzo e data restano. */
  async finito(id: string) {
    const c = this.a.prendi('dispensa', id);
    if (!c) return;
    vibra(8);
    await this.metti('dispensa', id, { ...c.d, finito: true });
    this.di(`${tn(c.d.nome)}: finito`, {
      nome: 'Annulla',
      fai: () => {
        const { finito: _, ...d } = this.a.prendi('dispensa', id)?.d ?? c.d;
        void this.metti('dispensa', id, d);
      },
    });
  }
  // ---- che cosa comprare ----
  /** Con un provider l'idea arriva qui; altrimenti il prompt va nella chat che si usa, e si incolla la risposta. */
  async chiediSpesa(testo: string, giorni: number, dove: 'app' | 'chat'): Promise<void> {
    await this.preferenze({ menuTesto: testo.trim() || undefined, menuGiorni: giorni });
    const scrivi = (dove: 'chat' | 'app') => promptSpesa(this.a, { giorni, testo }, dove);
    if (dove === 'chat' || !this.puoChiedere()) {
      const x = scrivi('chat');
      if (telefono && !this.pref.chatQuale) return void (await nativo('condividi', { testo: x, foto: [] }));
      await copia(x);
      this.di(
        'Copiato: incollalo nella tua chat, poi torna qui e incolla la risposta',
        this.pref.chatQuale
          ? { nome: `Apri ${CHAT[this.pref.chatQuale].nome}`, fai: () => this.apriChat() }
          : undefined,
      );
      return;
    }
    const x = await this.chiedi({ sistema: 'Rispondi solo con un oggetto JSON.', testo: scrivi('app'), immagini: [] });
    const z = leggi(trovaJson(x.testo)).azioni.find(y => y.tipo === 'da_comprare');
    if (!z) throw new Error('La risposta non era leggibile.');
    await this.prendiPensata(z);
  }
  private async prendiPensata({ cose, nota }: Pensata) {
    const prima = this.pref.pensata;
    vibra(12);
    await this.preferenze({ pensata: { cose, ...(nota ? { nota } : {}), dal: giornoDi(new Date()) } });
    this.di(
      'La lista proposta è nella pagina Spesa',
      prima && { nome: 'Annulla', fai: () => void this.preferenze({ pensata: prima }) },
    );
  }
  gruppo(nome: string) {
    return gruppoDi(nome);
  }
  /** La domenica sera, una volta sola. Se il telefono dormiva arriva appena si sveglia, ma non oltre il lunedì. */
  /** Un guasto serio si dice anche ad app chiusa: subito, e poi ogni tre giorni finché resta. */
  private async avvisaGuasti() {
    if (!telefono) return;
    const detti = (await leggiCosa<Record<string, number>>('guasti-detti')) ?? {};
    const l = daSistemare(this).filter(x => x.avvisa);
    const ora = new Date().getHours();
    for (const x of l) {
      // Di notte si aspetta: non è mai così urgente.
      if (Date.now() - (detti[x.id] ?? 0) < 3 * 864e5 || ora < 8 || ora >= 22) continue;
      await nativo('avvisa', { id: `guasto-${x.id}`, pasto: `sistema:${x.dove}`, titolo: x.t, testo: x.dice });
      detti[x.id] = Date.now();
    }
    for (const k of Object.keys(detti)) if (!l.some(x => x.id === k)) delete detti[k];
    await salvaCosa('guasti-detti', detti);
  }
  // ---- il giro con la chat ----
  /** Apre la chat scelta. Al ritorno, sul telefono, se negli appunti c'è una risposta nuova entra da sola. */
  apriChat() {
    if (!this.pref.chatQuale) return;
    this.attesaChat = Date.now();
    const x = document.createElement('a');
    x.href = CHAT[this.pref.chatQuale].url;
    x.target = '_blank';
    x.rel = 'noreferrer';
    x.click();
  }
  private attesaChat = 0;
  private async rispostaPronta() {
    if (!telefono || !this.attesaChat || document.hidden) return;
    if (Date.now() - this.attesaChat < 3000) return;
    const da = this.attesaChat;
    this.attesaChat = 0;
    if (Date.now() - da > 60 * 60_000) return;
    const t = (await incolla().catch(() => '')).trim();
    if (!t || !sembraJson(t) || ePrompt(t)) return;
    const h = impronta(t);
    if (((await leggiCosa<{ h: string }[]>('importati')) ?? []).some(x => x.h === h)) return;
    await this.importa(t).catch(e => this.di((e as Error).message, undefined, 'errore'));
  }
  private async avvisaSettimana() {
    if (!telefono || this.pref.riepilogo === false) return;
    const adesso = new Date();
    const lun = daRaccontare(this.a, adesso);
    if (
      !lun ||
      (adesso.getDay() !== 0 && adesso.getDay() !== 1) ||
      adesso.getHours() < 9 ||
      (await leggiCosa('settimana-avviso')) === lun ||
      this.pref.settimanaVista === lun
    )
      return;
    const [titolo, ...resto] = frasi(settimana(this.a, lun, adesso));
    await nativo('avvisa', {
      id: `settimana-${lun}`,
      pasto: `settimana:${lun}`,
      titolo: 'La tua settimana',
      testo: [titolo, ...resto].join(' '),
    });
    await salvaCosa('settimana-avviso', lun);
  }
  mangia(titolo: string, voci: Voce[], giorno: string, margine?: Pasto['margine'], margini?: Pasto['margini']) {
    return this.ripeti(
      {
        giorno,
        ora: '',
        momento: 'pranzo',
        titolo,
        voci,
        ...(margine ? { margine } : {}),
        ...(margini ? { margini } : {}),
        fonte: { tipo: 'ripetuto' },
        creato: 0,
      },
      giorno,
    );
  }

  // ---- cervelli ----
  /** I fornitori in ordine d'uso. Sul computer sono i suoi, sul telefono quelli del telefono. */
  cervelli(): Cervello[] {
    const l = diretto ? (this.pref.cervelli ?? (telefono ? [luna()] : [])) : (this.pc?.cervelli ?? []);
    return CODEX ? l : l.filter(c => c.id !== LUNA);
  }
  private salvaCervelli(l: Cervello[]) {
    return this.preferenze({ cervelli: l });
  }
  private async suPc(corpo: object) {
    const x = await chiama<StatoPc & { ms?: number; modelli?: string[] }>('/api/cervelli', corpo);
    if (x.cervelli) {
      this.pc = x;
      this.cambia();
    }
    return x;
  }
  async ricaricaPc() {
    if (telefono || soloWeb) return;
    this.pc = await chiama<StatoPc>('/api/stato').catch(() => null);
    this.cambia();
  }
  async ordinaCervelli(ids: string[]) {
    if (!diretto) return void (await this.suPc({ azione: 'ordine', ids }));
    const l = this.cervelli();
    await this.salvaCervelli(ids.map(i => l.find(c => c.id === i)!).filter(Boolean));
  }
  async accendiCervello(id: string, acceso: boolean) {
    if (!diretto) return void (await this.suPc({ azione: 'accendi', id, acceso }));
    await this.salvaCervelli(this.cervelli().map(c => (c.id === id ? { ...ripulito(c), acceso } : c)));
    if (acceso) this.risveglia();
  }
  async salvaCervello(c: Cervello, chiave?: string) {
    if (!diretto) return void (await this.suPc({ azione: 'salva', cervello: c, chiave }));
    const { coda } = await chiaveQui({
      id: c.id,
      base: c.base,
      ...(chiave ? { chiave } : {}),
    });
    if (!coda) throw new Error('Manca la chiave.');
    const l = this.cervelli();
    const prima = l.find(x => x.id === c.id);
    const nuovo = { ...ripulito(prima ?? c), ...c, coda };
    await this.salvaCervelli(prima ? l.map(x => (x.id === c.id ? nuovo : x)) : aggiungi(l, nuovo));
  }
  async togliCervello(id: string) {
    if (!diretto) return void (await this.suPc({ azione: 'togli', id }));
    await chiaveQui({ id, togli: true });
    await this.salvaCervelli(this.cervelli().filter(c => c.id !== id));
  }
  /** Una chiave incollata per vedere i modelli e poi non salvata: non deve restare in giro. */
  async scartaBozza(id: string) {
    if (diretto && !this.cervelli().some(c => c.id === id)) await chiaveQui({ id, togli: true }).catch(() => {});
  }
  async modelliDi(c: ConfigApi & { id: string }, chiave?: string): Promise<string[]> {
    if (!diretto) return (await this.suPc({ azione: 'modelli', cervello: c, chiave })).modelli ?? [];
    if (chiave) await chiaveQui({ id: c.id, base: c.base, chiave });
    return modelliApi(c, segnaposto(c.id), httpQui);
  }
  /** Una domanda minuscola a uno solo, per sapere se risponde e in quanto tempo. */
  async provaCervello(id: string): Promise<number> {
    if (!diretto) return (await this.suPc({ azione: 'prova', id })).ms ?? 0;
    const l = this.cervelli().map(c => (c.id === id ? { ...ripulito(c), acceso: c.acceso } : c));
    const c = l.find(x => x.id === id);
    if (!c) throw new Error('Questo fornitore non c’è più.');
    const t = Date.now();
    try {
      if (c.id === LUNA) await this.daiNodi(PROVA);
      else await chiediApi(c, segnaposto(c.id), PROVA, httpQui);
      const ms = Date.now() - t;
      c.esito = { quando: Date.now(), ok: true, ms };
      return ms;
    } catch (e) {
      c.esito = {
        quando: Date.now(),
        ok: false,
        dice: (e as Error).message,
        causa: e instanceof ErroreMotore ? e.causa : 'altro',
      };
      throw e;
    } finally {
      await this.salvaCervelli(l);
    }
  }
  private async daiNodi(r: Richiesta): Promise<Risposta> {
    let peggio: ErroreMotore | undefined;
    if (!this.nodi.length) throw new ErroreMotore('assente', 'Nessun computer collegato.');
    for (const n of this.nodi)
      try {
        const x = await this.verso(n, '/api/cervello', { metodo: 'POST', corpo: JSON.stringify(r), scadenza: 200_000 });
        const d = JSON.parse(x.testo);
        if (x.stato !== 200)
          throw new ErroreMotore(
            x.stato === 401 ? 'chiave' : (d.causa ?? 'altro'),
            d.errore ?? 'Il computer non risponde bene.',
            d.riprova,
          );
        return d;
      } catch (e) {
        const m =
          e instanceof ErroreMotore
            ? e
            : new ErroreMotore('rete', 'Il computer con Luna non risponde.', Date.now() + 40_000);
        if (!peggio || peggio.causa === 'rete') peggio = m;
      }
    throw peggio!;
  }
  private async chiedi(r: Richiesta): Promise<Risposta> {
    if (!diretto) return this.daiNodi(r);
    const l = this.cervelli().map(c => ({ ...c }));
    const usabili = l.filter(c => c.id !== LUNA || this.nodi.length > 0);
    return chiediATutti(
      usabili,
      r.immagini.length > 0,
      async c =>
        c.id === LUNA
          ? this.daiNodi(r)
          : {
              testo: await chiediApi(c, segnaposto(c.id), r, httpQui),
              motore: 'api' as const,
              modello: c.modello,
              nome: nomeCervello(c),
            },
      () => {
        const m = new Map(l.map(c => [c.id, c]));
        void this.salvaCervelli(
          this.cervelli().map(c => {
            const x = m.get(c.id);
            return x ? { ...c, esito: x.esito, usi: x.usi, ultimo: x.ultimo, pausa: x.pausa, cieco: x.cieco } : c;
          }),
        );
      },
    );
  }
  async verso(
    n: Nodo,
    p: string,
    o: { metodo?: string; corpo?: string; corpoB64?: string; binario?: boolean; scadenza?: number } = {},
  ) {
    let ultimo: unknown;
    for (const base of n.indirizzi)
      try {
        const r = await rete({
          url: base + p,
          metodo: o.metodo ?? 'GET',
          intestazioni: {
            'content-type': o.corpoB64 ? 'image/jpeg' : 'application/json',
            ...(n.chiave ? { 'x-ciba-chiave': n.chiave } : {}),
          },
          corpo: o.corpo,
          corpoB64: o.corpoB64,
          binario: o.binario,
          scadenza: o.scadenza ?? 12_000,
        });
        if (n.indirizzi[0] !== base) n.indirizzi = [base, ...n.indirizzi.filter(b => b !== base)];
        return r;
      } catch (e) {
        ultimo = e;
      }
    throw ultimo ?? new Error('irraggiungibile');
  }

  // ---- allineamento fra nodi ----
  async sincronizza() {
    if (this.inSync) {
      this.ancora = true;
      return;
    }
    this.inSync = true;
    try {
      await Promise.all(this.nodi.map(n => this.allinea(n)));
    } finally {
      this.inSync = false;
      this.online = this.nodi.some(n => n.vivo);
      await salvaCosa('nodi', this.nodi);
      this.cambia();
      if (this.ancora) {
        this.ancora = false;
        void this.sincronizza();
      }
    }
  }
  private async allinea(n: Nodo) {
    try {
      const adesso = Date.now();
      const chiavi = n.visto ? [...n.coda] : [...this.a.righe.keys()];
      const mie = chiavi.map(k => this.a.righe.get(k)).filter(r => !!r);
      const segno = new Map(mie.map(r => [`${r.t}/${r.id}`, r.agg]));
      const x = await this.verso(n, '/api/sync', { metodo: 'POST', corpo: JSON.stringify({ dal: n.dal, righe: mie }) });
      if (x.stato !== 200) {
        n.vivo = false;
        return;
      }
      const d = JSON.parse(x.testo) as { righe: Riga[]; segnalibro: number };
      // Al primo incontro si manda tutto: quello che è cambiato mentre la richiesta viaggiava va rimandato.
      const candidate = n.visto ? n.coda : [...this.a.righe.keys()];
      n.visto = adesso;
      n.coda = candidate.filter(k => segno.get(k) !== this.a.righe.get(k)?.agg);
      await this.scrivi(d.righe, n.id);
      n.dal = d.segnalibro;
      n.vivo = true;
      const fatte = new Set((await leggiCosa<string[]>(`foto:${n.id}`)) ?? []);
      let nuove = 0;
      for (const f of this.a.tutte('foto')) {
        if (fatte.has(f.id)) continue;
        const b = await leggiFoto(f.id);
        if (!b) continue;
        const y = await this.verso(n, `/api/foto/${f.id}`, {
          metodo: 'PUT',
          corpoB64: await inB64(b),
          scadenza: 60_000,
        });
        if (y.stato === 200) {
          fatte.add(f.id);
          nuove++;
        }
      }
      if (nuove) await salvaCosa(`foto:${n.id}`, [...fatte]);
    } catch {
      n.vivo = false;
    }
  }
  fotoDaNodi = async (id: string): Promise<Blob | null> => {
    for (const n of this.nodi)
      try {
        const r = await this.verso(n, `/api/foto/${id}`, { binario: true, scadenza: 30_000 });
        if (r.stato === 200 && r.b64) return daB64(r.b64);
      } catch {
        /* il prossimo */
      }
    return null;
  };
  /** Un link si può aprire da qualunque pagina: prima di dare il diario a un computer si dice a quale, e si aspetta un sì. */
  chiediCollega(testo: string) {
    const q = new URLSearchParams(testo.slice(testo.search(/[?#]/) + 1));
    // Tutti gli indirizzi, interi: il diario va al primo che risponde, non per forza al primo della lista.
    const dove = indirizziDi(q).join(', ');
    const nome = nomeDi(q);
    if (!q.get('k') || !dove) return this.di('Questo codice non è di Ciba', undefined, 'errore');
    this.di(
      `Vuoi collegare ${nome} (${dove})? Riceverà tutto il tuo diario. Fallo solo se è un tuo computer.`,
      { nome: 'Collega', fai: () => void this.collega(testo) },
      undefined,
      30_000,
    );
    this.avviso!.resta = true;
  }
  async collega(testo: string) {
    const q = new URLSearchParams(testo.slice(testo.search(/[?#]/) + 1));
    const chiave = q.get('k'),
      u = indirizziDi(q),
      nome = nomeDi(q);
    if (!chiave || !u.length) {
      this.di('Questo codice non è di Ciba', undefined, 'errore');
      return false;
    }
    this.nodi = [
      ...this.nodi.filter(n => n.nome !== nome),
      { id: nuovoId(), nome, indirizzi: u, chiave, dal: 0, coda: [] },
    ];
    await this.sincronizza();
    const ok = this.nodi.at(-1)?.vivo;
    this.di(ok ? `Collegato a ${nome}` : `${nome} è salvato: si collega appena lo vedo`);
    for (const i of this.invii) i.riprova = undefined;
    void this.smaltisci();
    void this.versioni();
    return true;
  }
  async scollega(id: string) {
    this.nodi = this.nodi.filter(n => n.id !== id);
    await salvaCosa('nodi', this.nodi);
    this.cambia();
  }

  // ---- guscio ----
  /** Ad Android servono gli orari e che cosa è già segnato: il promemoria di un pasto fatto non parte. */
  private avvisaAndroid() {
    if (!telefono) return;
    const oggi = giornoDi(new Date());
    void nativo('promemoria', {
      lista: (this.pref.promemoria ?? [])
        .filter(p => p.si)
        .map(p => ({
          k: p.k,
          ora: p.ora,
          titolo: DOMANDA[p.k],
          testo: this.conModello() ? 'Rispondi qui sotto, o tocca per aprire Ciba.' : 'Tocca per segnarlo.',
        })),
      scrivi: this.puoChiedere(),
      giorno: oggi,
      fatti: this.a.pastiDel(oggi).map(p => p.d.momento),
    }).catch(() => {});
  }
  private riquadro() {
    if (!telefono) return;
    this.avvisaAndroid();
    const ps = this.a.pastiDel(giornoDi(new Date()));
    let k = 0,
      p = 0;
    for (const x of ps)
      for (const v of x.d.voci) {
        k += ((v.per100.energia_kcal ?? 0) * v.grammi) / 100;
        p += ((v.per100.proteine_g ?? 0) * v.grammi) / 100;
      }
    void nativo('riquadro', {
      giorno: giornoDi(new Date()),
      kcal: Math.round(k),
      proteine: Math.round(p),
      obiettivo: obiettivo(this.a, giornoDi(new Date())).energia ?? 0,
    }).catch(() => {});
  }
  /** I pasti salvati con l'app di prima (0.2.0): si portano dentro una volta sola. */
  private async vecchiaApp() {
    if (await leggiCosa('vecchia-app')) return;
    const { testo } = await nativo<{ testo: string | null }>('vecchi');
    if (testo) {
      const K: Record<string, Nutriente> = {
        energy_kcal: 'energia_kcal',
        protein_g: 'proteine_g',
        carb_g: 'carboidrati_g',
        fat_g: 'grassi_g',
        fiber_g: 'fibra_g',
        calcium_mg: 'calcio_mg',
        iron_mg: 'ferro_mg',
        magnesium_mg: 'magnesio_mg',
        potassium_mg: 'potassio_mg',
        zinc_mg: 'zinco_mg',
        sodium_mg: 'sodio_mg',
        vita_ug: 'vitamina_a_ug',
        vitc_mg: 'vitamina_c_mg',
        vitd_ug: 'vitamina_d_ug',
        vitb12_ug: 'vitamina_b12_ug',
        folate_ug: 'folato_ug',
      };
      const S: Record<string, Momento> = { BREAKFAST: 'colazione', LUNCH: 'pranzo', DINNER: 'cena', SNACK: 'spuntino' };
      const H: Record<Momento, string> = { colazione: '08:30', pranzo: '13:15', cena: '20:15', spuntino: '17:00' };
      const righe: Riga[] = [];
      for (const p of (JSON.parse(testo).pasti ?? []) as {
        eventoId: string;
        data: string;
        slot: string;
        testo: string;
        creato: string;
        ingredienti: { nome: string; grammi: number | null }[];
        nutrienti: Record<string, { parzialeNoto: number | null }>;
      }[]) {
        const m =
          S[p.slot] ??
          (MOMENTI.includes(p.slot?.toLowerCase() as Momento) ? (p.slot.toLowerCase() as Momento) : 'spuntino');
        const g = p.ingredienti.reduce((s, i) => s + (i.grammi ?? 0), 0) || 100;
        const per100: Voce['per100'] = {};
        for (const [k, v] of Object.entries(p.nutrienti ?? {}))
          if (K[k] && v.parzialeNoto != null) per100[K[k]] = (v.parzialeNoto / g) * 100;
        const nome = p.ingredienti.map(i => i.nome.toLowerCase()).join(' e ') || p.testo;
        righe.push({
          t: 'pasto',
          id: p.eventoId,
          agg: Date.now(),
          d: {
            giorno: p.data,
            ora: H[m],
            momento: m,
            titolo: nome.charAt(0).toUpperCase() + nome.slice(1),
            testo: p.testo,
            voci: [{ nome, alimento: slug(nome), grammi: g, come: 'detta', per100 }],
            fonte: { tipo: 'storico' },
            creato: Date.parse(p.creato) || Date.now(),
          },
        });
      }
      await this.scrivi(righe);
    }
    await salvaCosa('vecchia-app', true);
  }
}
export const app = new App();
export function useApp() {
  useSyncExternalStore(app.iscrivi, app.versione);
  return app;
}
