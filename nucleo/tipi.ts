// Il vocabolario di Ciba. Lo usano uguale il telefono, il server e gli agenti.

/** Chiavi con l'unità nel nome: sono le stesse nel database, nel JSON copiato e in quello incollato. */
export const NUTRIENTI = [
  { k: 'energia_kcal', nome: 'Energia', u: 'kcal', rif: null },
  { k: 'proteine_g', nome: 'Proteine', u: 'g', rif: null },
  { k: 'carboidrati_g', nome: 'Carboidrati', u: 'g', rif: null },
  { k: 'zuccheri_g', nome: 'Zuccheri', u: 'g', rif: null },
  { k: 'grassi_g', nome: 'Grassi', u: 'g', rif: null },
  { k: 'saturi_g', nome: 'Grassi saturi', u: 'g', rif: null },
  { k: 'fibra_g', nome: 'Fibra', u: 'g', rif: 25 },
  { k: 'alcol_g', nome: 'Alcol', u: 'g', rif: null },
  { k: 'calcio_mg', nome: 'Calcio', u: 'mg', rif: 1000 },
  { k: 'ferro_mg', nome: 'Ferro', u: 'mg', rif: 10 },
  { k: 'magnesio_mg', nome: 'Magnesio', u: 'mg', rif: 240 },
  { k: 'potassio_mg', nome: 'Potassio', u: 'mg', rif: 3900 },
  { k: 'zinco_mg', nome: 'Zinco', u: 'mg', rif: 12 },
  { k: 'sodio_mg', nome: 'Sodio', u: 'mg', rif: 1500 },
  { k: 'vitamina_a_ug', nome: 'Vitamina A', u: 'µg', rif: 700 },
  { k: 'vitamina_c_mg', nome: 'Vitamina C', u: 'mg', rif: 105 },
  { k: 'vitamina_d_ug', nome: 'Vitamina D', u: 'µg', rif: 15 },
  { k: 'vitamina_b12_ug', nome: 'Vitamina B12', u: 'µg', rif: 2.4 },
  { k: 'folato_ug', nome: 'Folati', u: 'µg', rif: 400 },
  { k: 'caffeina_mg', nome: 'Caffeina', u: 'mg', rif: null },
] as const;

export type Nutriente = (typeof NUTRIENTI)[number]['k'];
/** Per ogni nutriente, il minimo e il massimo del totale. Quelli certi non ci sono. */
export type Margini = Partial<Record<Nutriente, [number, number]>>;
/** Un valore assente è sconosciuto, mai zero. */
export type Valori = Partial<Record<Nutriente, number>>;

export const MOMENTI = ['colazione', 'pranzo', 'cena', 'spuntino'] as const;
export type Momento = (typeof MOMENTI)[number];

/** Da dove viene la quantità: un numero senza provenienza non entra mai. */
export type ComeQuantita = 'detta' | 'etichetta' | 'foto' | 'abituale' | 'stimata' | 'corretta';
export type FonteValori = 'etichetta' | 'stima' | 'corretta' | 'json' | 'catalogo';

export interface Voce {
  nome: string;
  alimento: string;
  grammi: number;
  min?: number;
  max?: number;
  come: ComeQuantita;
  perche?: string;
  /** si beve: conta nel totale di quanto hai bevuto */
  bevanda?: boolean;
  per100: Valori;
}

export interface Domanda {
  testo: string;
  opzioni: string[];
}

export interface Pasto {
  giorno: string;
  ora: string;
  momento: Momento;
  titolo: string;
  testo?: string;
  foto?: string[];
  voci: Voce[];
  domanda?: Domanda | null;
  /** fra quante e quante kcal può stare l'intero pasto: lo stima chi ha stimato il pasto, l'app non lo calcola */
  margine?: { min: number; max: number };
  /** lo stesso per gli altri nutrienti dell'intero pasto, stimato insieme alle calorie */ margini?: Margini;
  fonte: {
    tipo: 'luna' | 'api' | 'json' | 'ripetuto' | 'storico' | 'mano';
    modello?: string;
    /** il fornitore che ha risposto */ nome?: string;
  };
  creato: number;
}

export interface Alimento {
  nome: string;
  /** il nome italiano generico, quando `nome` è in un'altra lingua: gruppi, allergie e dispensa leggono questo */ it?: string;
  bevanda?: boolean;
  /** olio, latte, salse: la confezione dice ml, ma non è una cosa da bere */ liquido?: boolean;
  per100: Valori;
  fonte: FonteValori;
  dubbio?: boolean;
  /** codice a barre della confezione */
  codice?: string;
  /** quelli dichiarati in etichetta, chiavi di ALLERGENI */ allergeni?: string[];
  /** non scritti in etichetta: li ha stimati il modello */ stimati?: Nutriente[];
  /** l'alimento corrispondente nella tabella CIQUAL: «usata» se i valori vengono da lì, «vicina» se li conferma, «diversa» se il modello diceva un'altra cosa */
  tabella?: { codice: number; nome: string; esito: 'usata' | 'vicina' | 'diversa' };
}
/** Un giorno con tutto dentro, oppure no: le medie contano solo quelli completi. */
export interface Giorno {
  completo: boolean;
}
/** Acqua, caffè amaro, tè: cose che si bevono senza farne un pasto. */
export interface Sorso {
  giorno: string;
  ora: string;
  nome: string;
  ml: number;
  caffeina_mg?: number;
}
export interface Peso {
  giorno: string;
  kg: number;
}
export interface Attivita {
  giorno: string;
  ora: string;
  nome: string;
  minuti?: number;
  kcal?: number;
  dettaglio?: string;
  /** vista dalla band o da un'altra app, non scritta a mano */ letta?: boolean;
}
export interface Ricordo {
  testo: string;
}
export interface Proposta {
  titolo: string;
  /** lo ha dato il modello insieme alla proposta */ margine?: { min: number; max: number };
  margini?: Margini;
  perche?: string;
  voci: Voce[];
}
export interface Nota {
  giorno: string;
  ora: string;
  domanda: string;
  risposta: string;
  proposte?: Proposta[];
}
export interface Band {
  /** passi di ogni ora, e fin dove arrivano i dati del giorno */
  passi_ore?: number[];
  fino?: string;
  passi?: number;
  kcal?: number;
  battito_riposo?: number;
  battito_medio?: number;
  /** media di ogni ora del giorno, null dove la band non era al polso */
  battito_ore?: (number | null)[];
  sonno_min?: number;
  sonno_da?: string;
  sonno_a?: string;
  sonno_profondo_min?: number;
  sonno_rem_min?: number;
  sonno_leggero_min?: number;
  /** la notte in fila da sonno_da: p profondo, r REM, l leggero, s sveglio, ognuno coi suoi minuti */
  fasi?: string;
  /** ore del giorno in cui la band ha letto il battito */
  ore?: number;
}
export interface Profilo {
  altezza_cm?: number;
  anno_nascita?: number;
  sesso?: 'm' | 'f';
  energia_kcal?: number;
  proteine_g?: number;
  carboidrati_g?: number;
  grassi_g?: number;
  /** true: resta il numero scritto a mano. Altrimenti si adatta a peso, pasti e movimento */
  obiettivo_fisso?: boolean;
  /** quanto si vuole cambiare di peso, in kg a settimana */ ritmo_kg?: number;
  direzione?: string;
  acqua_ml?: number;
  caffeina_mg?: number;
  /** quanto ci si muove di solito: moltiplica il consumo a riposo */ attivita?: number;
  /** chiavi di ALLERGENI */ allergie?: string[];
  /** quelle scritte a mano, come le ha scritte */ allergie_mie?: string[];
  /** il peso a cui si vuole arrivare, se si vuole */ peso_meta?: number;
  /** percentuale di grasso, se la si sa */ grasso_pct?: number;
  /** la percentuale viene da DXA o plicometria di un professionista, non da una bilancia di casa: solo così entra nel conto */
  grasso_misurato?: boolean;
  /** come si danno gli obiettivi: poche domande, più domande, o i numeri scritti a mano. Assente vale rapido */
  livello?: 'rapido' | 'preciso' | 'manuale';
  lavoro?: 'nessuno' | 'seduto' | 'piedi' | 'fisico';
  /** ore a settimana */ lavoro_ore?: number;
  /** in un giorno normale, senza lo sport */ passi_solito?: number;
  sport?: 'nessuno' | 'forza' | 'resistenza' | 'misto';
  /** ore vere a settimana */ sport_ore?: number;
  /** kcal al giorno da fermo, misurate con la calorimetria */ riposo_kcal?: number;
  /** incinta o in allattamento: le formule non valgono e non si danno obiettivi */ gravidanza?: boolean;
  /** ha detto di avere, o aver avuto, un disturbo alimentare: niente obiettivi di calorie né proposte di dimagrire */
  delicato?: boolean;
  /** ha già visto la schermata di benvenuto */ iniziato?: boolean;
}
/** Una cosa comprata, se si ha voglia di dirlo. È un indizio, non un inventario: scade da sola dopo `dura` giorni. */
export interface Comprato {
  nome: string;
  giorno: string;
  ora: string;
  /** grammi come si compra. Se non detti, quelli di una confezione normale */ grammi?: number;
  /** true: i grammi sono una supposizione */ circa?: boolean;
  dura: number;
  /** quanto è costata, in euro */ prezzo?: number;
  negozio?: string;
  /** «giorno ora» stampati sullo scontrino: lo stesso scontrino letto due volte non raddoppia */ scontrino?: string;
  /** detta finita: non è più in casa, ma prezzo e data restano */ finito?: boolean;
}
/** Una cosa sulla lista della spesa. L'id viene dal nome, così non si ripete. */
export interface DaComprare {
  nome: string;
  creato: number;
  grammi?: number;
  /** se viene da un consiglio, che cosa porta */ perche?: string;
  /** è già nel carrello */ preso?: boolean;
}
/** Un cibo che non si vuole fra i consigli */
export interface Scarto {
  nome: string;
  giorno: string;
}
/** Una cosa che si segna da sola nei giorni scelti. Con `voci` è un pasto, senza è una bevanda. */
export interface Ripete {
  titolo: string;
  ora: string;
  /** 0 è domenica */ giorni: number[];
  /** da quando vale */ dal: string;
  momento?: Momento;
  voci?: Voce[];
  ml?: number;
  caffeina_mg?: number;
}
/** Porzioni già cucinate: ognuna è uguale a quella del pasto da cui avanzano. */
export interface Avanzo {
  titolo: string;
  voci: Voce[];
  porzioni: number;
  giorno: string;
  dura: number;
}
/** Un segnale già letto: per un po' non si ripete, su nessun dispositivo. */
export interface Visto {
  giorno: string;
}
/** Quanto può essere lontano il consumo ricavato dai dati. Il numero è un conto, il margine lo stima il modello. */
export interface Margine {
  giorno: string;
  /** il consumo a cui si riferisce */ per: number;
  min: number;
  max: number;
  perche?: string;
}
export interface Foto {
  mime: string;
  larghezza: number;
  altezza: number;
}

export interface Tipi {
  pasto: Pasto;
  alimento: Alimento;
  peso: Peso;
  attivita: Attivita;
  ricordo: Ricordo;
  nota: Nota;
  sorso: Sorso;
  giorno: Giorno;
  band: Band;
  profilo: Profilo;
  foto: Foto;
  dispensa: Comprato;
  scarto: Scarto;
  lista: DaComprare;
  ripete: Ripete;
  avanzo: Avanzo;
  visto: Visto;
  margine: Margine;
}
export type Tipo = keyof Tipi;

/** Tutto il database è fatto di questi. Fra due copie dello stesso vince la più recente. */
export type Riga<T extends Tipo = Tipo> = { [K in T]: { t: K; id: string; agg: number; via?: boolean; d: Tipi[K] } }[T];

/** Punto di partenza dei tasti rapidi. Appena l'IA stima una tua bevanda, valgono i suoi numeri (bevandeRapide). */
export const BEVANDE: { nome: string; ml: number; caffeina_mg?: number }[] = [
  { nome: 'Espresso', ml: 30, caffeina_mg: 63 },
  { nome: 'Moka', ml: 50, caffeina_mg: 95 },
  { nome: 'Tè', ml: 200, caffeina_mg: 40 },
  { nome: 'Deca', ml: 30, caffeina_mg: 2 },
];
export const ACQUA = [200, 330, 500, 750];
/** 2 litri bevuti: parte dei 2,5 l totali che EFSA indica per un uomo adulto. 400 mg: la quantità giornaliera di caffeina che EFSA non associa a rischi negli adulti sani. */
export const RIF_ACQUA = 2000,
  RIF_CAFFEINA = 400;

/** Vuoto apposta: lo riempie chi usa l'app. Nasce con istante zero, così non vince mai su un profilo vero. */
export const PROFILO_INIZIALE: Profilo = {};
