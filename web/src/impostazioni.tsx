import { useEffect, useRef, useState, type ReactNode } from 'react';
import qrcode from 'qrcode-generator';
import {
  Bell,
  Check,
  ChevronRight,
  HeartHandshake,
  Copy,
  Download,
  HardDrive,
  Laptop,
  LifeBuoy,
  Lightbulb,
  MessageCircle,
  Palette,
  Plus,
  Smartphone,
  Sparkles,
  Upload,
  UserRound,
  Watch,
  X,
} from 'lucide-react';
import { SpiegaChat } from './scelta.tsx';
import { Cervelli } from './cervelli.tsx';
import { chiama, type StatoPc } from './pc.ts';
import { soloWeb } from './vetrina.ts';
import type { Vai } from './main.tsx';
import { giornoDi, nuovoId, dataDi, oraDi, ultimoPeso } from '../../nucleo/calcoli.ts';
import { APP_CORPO, leggiCsv, nomeDispositivo, nomeFonte, pesiDaFile } from '../../nucleo/dispositivi.ts';
import { ALLERGENI, ATTIVITA, energiaScelta } from '../../nucleo/persona.ts';
import { DA_SALUTE, quantoFa, righeBand, statoBand } from '../../nucleo/band.ts';
import { riguardo } from '../../nucleo/riguardo.ts';
import { CAMPI, datiPerAnalisi, esempioFormato, schemaFormato, esporta } from '../../nucleo/formato.ts';
import { promptScontrino } from '../../nucleo/prompt.ts';
import type { Profilo, Riga } from '../../nucleo/tipi.ts';
import { app, useApp, type Preferenze, type Funzione } from './stato.ts';
import { copia, nativo, salvaFile, telefono, vibra } from './guscio.ts';
import { dataMedia, Foglio, n0 } from './pezzi.tsx';
import { nomeCervello } from '../../nucleo/cervelli.ts';
import { macroDi, piano } from '../../nucleo/piano.ts';
import { Consiglio, Mete } from './piano.tsx';
import { AMano, Approfondito, ScegliLivello } from './livelli.tsx';
import { accesi, ScegliPromemoria } from './promemoria.tsx';
import { LINGUA, LINGUE } from '../../nucleo/lingua.ts';
import { Aiuto, REPO } from './aiuto.tsx';
import { ScegliLingua } from './lingue.tsx';
import { TuttiGuasti } from './guasti.tsx';
import { doppioni, unisci } from '../../nucleo/doppioni.ts';
import { giorniDetti } from './ripete.tsx';

const Gruppo = ({ t, children, nota }: { t: string; children: ReactNode; nota?: ReactNode }) => (
  <section className="gruppo">
    <h2>{t}</h2>
    {children}
    {nota && <p className="nota-g">{nota}</p>}
  </section>
);
const errore = (e: unknown) => app.di((e as Error).message, undefined, 'errore');

const Interruttore = ({
  id,
  t,
  s,
  si,
  metti,
}: {
  id: string;
  t: string;
  s: string;
  si: boolean;
  metti: (x: boolean) => void;
}) => (
  <label className="interruttore">
    <span>
      <b>{t}</b>
      <small>{s}</small>
    </span>
    <input id={`i-${id}`} type="checkbox" role="switch" checked={si} onChange={e => metti(e.target.checked)} />
  </label>
);
/** Funzioni che servono solo a qualcuno: spente finché non le si vuole. */
function InPiu() {
  const a = useApp();
  return (
    <Gruppo t="Funzioni in più">
      <Interruttore
        id="spesa"
        t="Spesa"
        s="Una lista divisa per reparto, idee da quello che ti manca, e quello che forse hai in casa. Spenta, la pagina sparisce: i dati restano."
        si={a.conSpesa()}
        metti={spesa => void a.preferenze({ spesa })}
      />
      <Interruttore
        id="segna-acqua"
        t="Quanto bevi"
        s="L’acqua in Oggi, con un tocco, e il suo grafico. Spenta sparisce: i dati restano."
        si={a.conAcqua()}
        metti={segnaAcqua => void a.preferenze({ segnaAcqua })}
      />
      <Interruttore
        id="segna-caffe"
        t="Caffè e caffeina"
        s="Quanta ne prendi, quanta è ancora in circolo e fino a che ora non ti toglie sonno. Spenta sparisce: i dati restano."
        si={a.conCaffe()}
        metti={segnaCaffe => void a.preferenze({ segnaCaffe })}
      />
      {a.conModello() && (
        <Interruttore
          id="bilancia"
          t="Piatto sulla bilancia"
          s="Metti il piatto sulla bilancia da cucina e fai una foto dopo ogni ingrediente, col display in vista. Mandi le foto insieme: il modello ricava il peso di ciascuno dalla differenza, senza che tu scriva niente."
          si={!!a.pref.bilancia}
          metti={bilancia => void a.preferenze({ bilancia })}
        />
      )}
      <Interruttore
        id="copia-giorno"
        t="Copia i pasti di un giorno"
        s="Se oggi mangi come un altro giorno, apri quel giorno e tocca «Copia questi pasti in oggi». Li aggiunge tutti insieme, con le stesse quantità, e puoi annullare."
        si={!!a.pref.copiaGiorno}
        metti={copiaGiorno => void a.preferenze({ copiaGiorno })}
      />
    </Gruppo>
  );
}
/** Quanto Ciba parla da sola. */
function Segnali() {
  const a = useApp();
  return (
    <Gruppo t="Consigli">
      <label className="interruttore">
        <span>
          <b>Una cosa alla volta in Oggi</b>
          <small>
            Regole fatte di conti: parlano solo con abbastanza dati, e dopo averle lette tacciono per un po’.
          </small>
        </span>
        <input
          id="segnali"
          type="checkbox"
          role="switch"
          checked={a.pref.segnali !== false}
          onChange={e => void a.preferenze({ segnali: e.target.checked })}
        />
      </label>
      {a.conModello() && (
        <label className="interruttore">
          <span>
            <b>I dubbi li chiede al modello</b>
            <small>
              Quando i numeri mostrano qualcosa ma non dicono perché. Al massimo una domanda ogni tre giorni; spento,
              c’è il pulsante.
            </small>
          </span>
          <input
            id="interpreta-i"
            type="checkbox"
            role="switch"
            checked={a.pref.interpreta === true}
            onChange={e => void a.preferenze({ interpreta: e.target.checked })}
          />
        </label>
      )}
    </Gruppo>
  );
}

export type Blocco =
  'stima' | 'notifiche' | 'corpo' | 'persona' | 'consigli' | 'dispositivi' | 'formato' | 'dati' | 'aspetto' | 'aiuto';
const TITOLI: Record<Blocco, string> = {
  stima: 'Chi stima i pasti',
  notifiche: 'Notifiche',
  corpo: 'Band e orologio',
  persona: 'Su di te',
  consigli: 'Consigli e funzioni',
  dispositivi: 'Altri dispositivi',
  formato: 'Chat e agenti',
  dati: 'Dati e copie',
  aspetto: 'Aspetto e lingua',
  aiuto: 'Aiuto e idee',
};
const ICONE: Record<Blocco, typeof Bell> = {
  stima: Sparkles,
  notifiche: Bell,
  corpo: Watch,
  persona: UserRound,
  consigli: Lightbulb,
  dispositivi: Laptop,
  formato: MessageCircle,
  dati: HardDrive,
  aspetto: Palette,
  aiuto: LifeBuoy,
};
const TEMI: Record<Preferenze['tema'], string> = { sistema: 'Come il telefono', chiaro: 'Chiaro', scuro: 'Scuro' };

/** Un blocco per argomento, e sotto al nome come sta adesso: spesso basta leggerlo, senza aprire. */
export function Impostazioni({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  useEffect(() => {
    void a.ricaricaPc();
  }, []);
  const p = a.a.profilo();
  const energia = energiaScelta(p, ultimoPeso(a.a)?.kg);
  const sb = statoBand(a.a, giornoDi(new Date()));
  const pronti = a.pronti();
  const quanti = accesi().length;
  const come: [Blocco, string][] = [
    [
      'stima',
      pronti.length
        ? `${nomeCervello(pronti[0])}${pronti.length > 1 ? ` e ${pronti.length - 1} di riserva` : ''}${a.pref.chat ? ', più la chat' : ''}`
        : a.pref.chat
          ? 'La tua chat'
          : 'Da scegliere',
    ],
    [
      'persona',
      energia ? `${n0(energia)} kcal${p.proteine_g ? `, ${n0(p.proteine_g)} g di proteine` : ''}` : 'Senza obiettivo',
    ],
    ...(telefono || soloWeb
      ? ([
          [
            'notifiche',
            a.tel && !a.tel.avvisi
              ? 'Bloccate da Android'
              : quanti
                ? `${quanti} promemoria al giorno`
                : 'Nessun promemoria',
          ],
        ] as [Blocco, string][])
      : []),
    ...(telefono
      ? ([
          [
            'corpo',
            a.pref.salute ? (sb ? `Ultimi dati ${quantoFa(sb.ultimo)}` : 'Collegata, ancora vuota') : 'Non collegata',
          ],
        ] as [Blocco, string][])
      : []),
    ['consigli', a.pref.segnali === false ? 'Consigli spenti' : 'Una cosa alla volta'],
    ...(soloWeb
      ? []
      : ([
          [
            'dispositivi',
            telefono
              ? a.nodi.length
                ? a.nodi.map(n => n.nome).join(', ')
                : 'Facoltativo'
              : (a.pc?.nodi?.map(n => n.nome).join(', ') ?? '') || 'Collega il telefono',
          ],
        ] as [Blocco, string][])),
    ['formato', 'Istruzioni da copiare'],
    ['dati', telefono ? 'Copia automatica ogni giorno' : soloWeb ? 'In questo browser' : 'Su questo computer'],
    ['aspetto', `${LINGUE.find(l => l.k === LINGUA)!.nome}, ${TEMI[a.pref.tema].toLowerCase()}`],
    ...(REPO ? ([['aiuto', 'Segnala, proponi, sostieni']] as [Blocco, string][]) : []),
  ];
  return (
    <div className="vista impostazioni">
      <header className="cima">
        <h1>Impostazioni</h1>
      </header>
      <TuttiGuasti apri={apri} />
      <div className="blocchi">
        {come.map(([k, dice]) => {
          const I = ICONE[k];
          return (
            <button key={k} onClick={() => apri({ tipo: 'imp', k })}>
              <I size={23} />
              <b>{TITOLI[k]}</b>
              <small>{dice}</small>
            </button>
          );
        })}
      </div>
      {/* Solo a chi può servire: l'ha detto lui, o lo dicono i suoi giorni. Agli altri sarebbe solo un'ombra. */}
      {(a.a.profilo().delicato || riguardo(a.a)) && (
        <button className="riguardo piano" onClick={() => apri({ tipo: 'riguardo' })}>
          <HeartHandshake size={24} />
          <span>
            <b>Se il cibo diventa un peso</b>
            <small>Con chi puoi parlarne</small>
          </span>
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}

/** I dati in un formato che si legge da solo: per una chat, un agente o un foglio di calcolo. */
function DaAnalizzare() {
  const a = useApp();
  const [g, setG] = useState(30);
  const testo = () => datiPerAnalisi(a.a, g || 3650);
  const errore = (e: unknown) => a.di((e as Error).message, undefined, 'errore');
  return (
    <div className="da-analizzare">
      <b>Esporta per un’analisi</b>
      <p>
        Pasti, totali con i margini, medie per settimana, peso, movimento e sonno, con la spiegazione dei campi. Si può
        dare a qualunque IA.
      </p>
      <div className="segmenti piccoli" role="tablist" aria-label="Quanti giorni di dati">
        {[7, 30, 90, 0].map(x => (
          <button key={x} role="tab" aria-selected={g === x} onClick={() => setG(x)}>
            {x ? `${x} giorni` : 'Tutto'}
          </button>
        ))}
      </div>
      <div className="fila">
        <button
          className="secondario"
          onClick={() =>
            void salvaFile(`ciba-dati-${giornoDi(new Date())}.txt`, testo(), 'text/plain')
              .then(() => a.di(telefono ? 'Salvato in Download' : 'File scaricato'))
              .catch(errore)
          }>
          <Download size={18} />
          Salva il file
        </button>
        <button
          className="secondario"
          onClick={() =>
            void copia(testo())
              .then(() => a.di('Dati copiati'))
              .catch(errore)
          }>
          <Copy size={18} />
          Copia
        </button>
      </div>
    </div>
  );
}

const FUNZIONI: { k: Funzione; t: string; s: string }[] = [
  { k: 'pasti', t: 'Pasti', s: 'Testo, foto e correzioni' },
  { k: 'scontrini', t: 'Scontrini', s: 'La foto della spesa' },
  { k: 'spesa', t: 'Che cosa compro', s: 'La lista pensata per te' },
  { k: 'domande', t: 'Domande e letture', s: 'Consigli, periodi e dubbi sui numeri' },
];
/** Con un provider collegato ogni funzione può passare di lì o dalla chat, ognuna per conto suo. */
function DoveVa() {
  const a = useApp();
  return (
    <Gruppo
      t="Chi fa che cosa"
      nota="La chat non consuma credito, il provider risponde qui. Vale come partenza: quando scrivi un pasto o chiedi la spesa puoi cambiare per una volta.">
      <div className="dove-va">
        {FUNZIONI.filter(f => a.conSpesa() || !['scontrini', 'spesa'].includes(f.k)).map(f => (
          <div key={f.k}>
            <span>
              <b>{f.t}</b>
              <small>{f.s}</small>
            </span>
            <div className="segmenti piccoli" role="tablist" aria-label={f.t}>
              {(['app', 'chat'] as const).map(d => (
                <button
                  key={d}
                  role="tab"
                  aria-selected={a.viaChat(f.k) === (d === 'chat')}
                  onClick={() => {
                    vibra(5);
                    void a.scegliVia(f.k, d);
                  }}>
                  {d === 'app' ? 'Provider' : 'Chat'}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Gruppo>
  );
}
function Stima({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  return (
    <>
      <Gruppo
        t="Provider API"
        nota={
          a.pronti().length
            ? undefined
            : 'Finché non ne colleghi uno, la casella per scrivere e le funzioni che ne hanno bisogno restano nascoste.'
        }>
        <Cervelli apri={apri} locale={soloWeb || !!a.pc?.locale} />
      </Gruppo>
      {a.puoChiedere() && <DoveVa />}
      <Gruppo t="ChatGPT o un’altra chat">
        <Interruttore
          id="chat"
          t="Usala con copia e incolla"
          s={
            a.pronti().length
              ? 'Quando scrivi un pasto compare anche «Stima con la chat», e decidi volta per volta.'
              : 'Racconti i pasti alla chat e incolli qui la risposta.'
          }
          si={!!a.pref.chat}
          metti={chat => void a.preferenze({ chat })}
        />
        {a.pref.chat && (
          <div className="spiega">
            <SpiegaChat />
          </div>
        )}
      </Gruppo>
    </>
  );
}
function Notifiche() {
  const a = useApp();
  return (
    <>
      <Gruppo t="Promemoria dei pasti">
        <ScegliPromemoria />
      </Gruppo>
      {telefono && (
        <Gruppo t="Riepilogo">
          <Interruttore
            id="riepilogo"
            t="La settimana, domenica sera"
            s="Una notifica sola, e solo se hai segnato almeno due giorni."
            si={a.pref.riepilogo !== false}
            metti={riepilogo => void a.preferenze({ riepilogo })}
          />
        </Gruppo>
      )}
      {telefono && <Chiusa />}
    </>
  );
}
function Aspetto() {
  const a = useApp();
  return (
    <>
      <Gruppo t="Tema">
        <div className="segmenti larghi" role="tablist">
          {(['sistema', 'chiaro', 'scuro'] as const).map(t => (
            <button key={t} role="tab" aria-selected={a.pref.tema === t} onClick={() => void a.preferenze({ tema: t })}>
              {TEMI[t]}
            </button>
          ))}
        </div>
      </Gruppo>
      <Gruppo t="Lingua">
        <ScegliLingua />
      </Gruppo>
    </>
  );
}
export function FoglioImpostazioni({ k, chiudi, apri }: { k: Blocco; chiudi: () => void; apri: Vai['apri'] }) {
  const a = useApp();
  const ricarica = () => void a.ricaricaPc();
  const uno = !['stima', 'notifiche', 'consigli', 'aspetto'].includes(k);
  return (
    <Foglio titolo={TITOLI[k]} chiudi={chiudi} alto>
      <div className={`impostazioni foglio-imp ${uno ? 'uno' : ''}`}>
        {k === 'stima' ? (
          <Stima apri={apri} />
        ) : k === 'notifiche' ? (
          <Notifiche />
        ) : k === 'corpo' ? (
          <Corpo />
        ) : k === 'persona' ? (
          <Persona apri={apri} />
        ) : k === 'consigli' ? (
          <>
            <InPiu />
            <Segnali />
            <SiRipete />
          </>
        ) : k === 'dispositivi' ? (
          <Nodi pc={a.pc} ricarica={ricarica} />
        ) : k === 'formato' ? (
          <Formato />
        ) : k === 'dati' ? (
          <Dati pc={a.pc} ricarica={ricarica} />
        ) : k === 'aiuto' ? (
          <Aiuto />
        ) : (
          <Aspetto />
        )}
      </div>
    </Foglio>
  );
}

const fa = (t?: number) => {
  if (!t) return 'mai visto';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 2 ? 'allineato adesso' : m < 90 ? `allineato ${m} minuti fa` : `allineato il ${dataMedia(new Date(t))}`;
};
function Nodi({ pc, ricarica }: { pc: StatoPc | null; ricarica: () => void }) {
  const a = useApp();
  const [q, setQ] = useState<{
    chiave: string;
    indirizzi: string[];
    nome: string;
    reteDiCasa: boolean;
    apk: boolean;
  } | null>(null);
  const [t, setT] = useState('');
  const [agg, setAgg] = useState(false);
  const carica = () => {
    if (!telefono)
      void chiama<NonNullable<typeof q>>('/api/collega')
        .then(setQ)
        .catch(() => {});
  };
  useEffect(carica, []);
  const link = q
    ? `${q.indirizzi[0]}/collega#u=${encodeURIComponent(q.indirizzi.join(','))}&k=${q.chiave}&n=${encodeURIComponent(q.nome)}`
    : '';
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!q?.indirizzi.length || !r.current) return;
    const c = qrcode(0, 'M');
    c.addData(link);
    c.make();
    r.current.innerHTML = c.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }, [link]);
  return (
    <Gruppo
      t="I tuoi dispositivi"
      nota="Ciba funziona tutta da sola qui: questo serve solo a chi vuole gli stessi dati anche su un altro dispositivo. Ognuno ha una copia completa, e quando si vedono si scambiano quello che manca.">
      {telefono ? (
        <div className="righe-imp">
          {a.nodi.map(n => (
            <div key={n.id}>
              <Laptop size={19} />
              <span>
                <b>{n.nome}</b>
                <small>{n.vivo ? 'collegato' : fa(n.visto)}</small>
              </span>
              <i className={n.vivo ? 'vivo' : ''} />
              <button className="tondo" aria-label={`Scollega ${n.nome}`} onClick={() => void a.scollega(n.id)}>
                <X size={17} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="righe-imp">
            {pc?.nodi?.map(n => (
              <div key={n.url}>
                <Laptop size={19} />
                <span>
                  <b>{n.nome}</b>
                  <small>{n.vivo ? 'collegato' : fa(n.visto)}</small>
                </span>
                <i className={n.vivo ? 'vivo' : ''} />
                <button
                  className="tondo"
                  aria-label={`Scollega ${n.nome}`}
                  onClick={() => void chiama('/api/nodi', { togli: n.url }).then(ricarica).catch(errore)}>
                  <X size={17} />
                </button>
              </div>
            ))}
          </div>
          {q &&
            (q.indirizzi.length ? (
              <div className="collega">
                <div className="qr" ref={r} aria-label="Codice per collegare il telefono" />
                <div>
                  <Smartphone size={20} />
                  <b>Collega il telefono</b>
                  <p>
                    Inquadralo con la fotocamera.{' '}
                    {q.apk ? 'Da lì installi l’app e la colleghi.' : 'L’app si collega da sola.'}
                  </p>
                  <button className="link" onClick={() => void copia(link).then(() => a.di('Link copiato'))}>
                    Copia il link
                  </button>
                </div>
              </div>
            ) : (
              <p className="nota-g">
                Per collegare il telefono accendi Tailscale su questo computer, oppure la rete di casa qui sotto.
              </p>
            ))}
          {q && (
            <label className="interruttore">
              <span>
                <b>Rete di casa</b>
                <small>
                  Raggiungibile anche senza Tailscale, solo da chi ha il codice e solo sulla rete dove lo accendi.
                </small>
              </span>
              <input
                id="lan"
                type="checkbox"
                role="switch"
                checked={q.reteDiCasa}
                onChange={e =>
                  void chiama('/api/config', { reteDiCasa: e.target.checked })
                    .then(() => setTimeout(carica, 300))
                    .catch(errore)
                }
              />
            </label>
          )}
        </>
      )}
      {agg ? (
        <form
          className="correggi"
          onSubmit={e => {
            e.preventDefault();
            if (telefono)
              void a.collega(t).then(ok => {
                if (ok) {
                  setT('');
                  setAgg(false);
                }
              });
            else
              void chiama('/api/nodi', { link: t })
                .then(() => {
                  setT('');
                  setAgg(false);
                  ricarica();
                })
                .catch(errore);
          }}>
          <input
            id="nodo-link"
            autoFocus
            value={t}
            onChange={e => setT(e.target.value)}
            placeholder="Incolla il link dell’altro computer"
          />
          <button className="tondo invia" aria-label="Collega">
            <Check size={20} />
          </button>
        </form>
      ) : (
        <button className="link" onClick={() => setAgg(true)}>
          {telefono ? 'Collega un computer' : 'Collega un altro computer o server'}
        </button>
      )}
    </Gruppo>
  );
}

/** Tutto quello che serve per far lavorare un'altra chat o un agente con lo stesso formato di Ciba. */
function Formato() {
  const a = useApp();
  const [copiato, setCopiato] = useState('');
  const prendi = (id: string, t: () => string) =>
    void copia(t())
      .then(() => {
        setCopiato(id);
        setTimeout(() => setCopiato(c => (c === id ? '' : c)), 2200);
      })
      .catch(errore);
  const noti = a.a.tutte('alimento').length;
  const Riga = ({ id, nome, dice, testo }: { id: string; nome: string; dice: string; testo: () => string }) => (
    <button className="copia-riga" onClick={() => prendi(id, testo)}>
      <span>
        <b>{nome}</b>
        <small>{dice}</small>
      </span>
      <i className={copiato === id ? 'fatto' : ''}>{copiato === id ? <Check size={18} /> : <Copy size={18} />}</i>
      <em role="status">{copiato === id ? 'Copiato' : ''}</em>
    </button>
  );
  return (
    <Gruppo t="Formato per chat e agenti">
      <div className="copie">
        <Riga
          id="prompt"
          nome="Prompt completo"
          dice="Per ChatGPT, Gemini, Claude: da incollare una volta, poi mandi foto o testo"
          testo={() => a.prompt()}
        />
        <Riga
          id="scontrino"
          nome="Solo per gli scontrini"
          dice="Mandi la foto dello scontrino e torna il JSON della spesa"
          testo={promptScontrino}
        />
        <Riga
          id="schema"
          nome="Solo i campi"
          dice="Lo schema JSON da rispettare, per un agente che ha già le sue istruzioni"
          testo={() => JSON.stringify(schemaFormato(), null, 2)}
        />
        <Riga
          id="esempio"
          nome="Un esempio compilato"
          dice="Un pasto già scritto nel formato giusto"
          testo={esempioFormato}
        />
      </div>
      <label className="interruttore">
        <span>
          <b>Metti i miei alimenti nel prompt</b>
          <small>
            {noti
              ? 'L’altra chat usa gli stessi nomi e le tue porzioni, e risponde più corto.'
              : 'Appena registri qualche pasto, l’altra chat userà i tuoi nomi e le tue porzioni.'}
          </small>
        </span>
        <input
          id="prompt-alimenti"
          type="checkbox"
          role="switch"
          checked={a.pref.promptAlimenti}
          onChange={e => void a.preferenze({ promptAlimenti: e.target.checked })}
        />
      </label>
      <details className="altro">
        <summary>Vedi i campi</summary>
        <dl className="campi">
          {CAMPI.map(c => (
            <div key={c.campo}>
              <dt>
                {c.campo}
                {c.serve && <span>serve</span>}
              </dt>
              <dd>{c.cosa}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Gruppo>
  );
}

function Persona({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  const p = a.a.profilo();
  const [t, setT] = useState('');
  const peso = ultimoPeso(a.a)?.kg;
  const conto = piano(p, peso);
  const resto = macroDi(p, p.energia_kcal);
  const auto = { carboidrati_g: resto.carboidrati, grassi_g: resto.grassi } as Partial<Record<keyof Profilo, number>>;
  const livello = p.livello ?? 'rapido';
  const metti = (x: Partial<Profilo>) => {
    const n = { ...p, ...x };
    // Chi seguiva il consiglio continua a seguirlo quando cambia un dato; un numero scelto a mano resta.
    if (conto && n.livello !== 'manuale' && x.energia_kcal === undefined && !('energia_kcal' in x)) {
      const c = piano(n, peso);
      if (c && p.energia_kcal === conto.energia) n.energia_kcal = c.energia;
      if (c && p.proteine_g === conto.proteine) n.proteine_g = c.proteine;
    }
    void a.metti('profilo', 'io', n);
  };
  const campo = (k: keyof Profilo, nome: string, u: string) => (
    <label key={k}>
      {nome}
      <span className="campo">
        <input
          id={`p-${k}`}
          key={String(p[k])}
          inputMode="numeric"
          defaultValue={p[k] == null ? '' : String(p[k])}
          placeholder={auto[k] != null ? n0(auto[k]!) : '–'}
          onBlur={e => {
            const v = Number(e.target.value.replace(',', '.'));
            const n = e.target.value.trim() && v > 0 ? v : undefined;
            if (n !== p[k])
              // Un'energia scritta qui è una scelta, per esempio del medico: resta quella.
              metti({ [k]: n, ...(k === 'energia_kcal' ? { obiettivo_fisso: n ? true : undefined } : {}) });
          }}
        />
        <small>{u}</small>
      </span>
    </label>
  );
  return (
    <Gruppo
      t="Su di te"
      nota={
        a.conModello()
          ? 'Puoi anche dirlo nella casella: «oggi peso 70,5», «voglio 110 g di proteine», «il caffè lo prendo amaro».'
          : undefined
      }>
      <div className="obiettivo-c">
        <ScegliLivello
          p={p}
          metti={k =>
            metti(
              k === 'manuale'
                ? { livello: k, obiettivo_fisso: true }
                : {
                    livello: k,
                    obiettivo_fisso: undefined,
                    ...(livello === 'manuale'
                      ? {
                          carboidrati_g: undefined,
                          grassi_g: undefined,
                          energia_kcal: piano({ ...p, livello: k }, peso)?.energia,
                          proteine_g: piano({ ...p, livello: k }, peso)?.proteine,
                        }
                      : {}),
                  },
            )
          }
        />
        {livello === 'preciso' && <Approfondito p={p} peso={peso} metti={metti} />}
        {livello === 'manuale' ? (
          <AMano p={p} metti={x => metti({ ...x, obiettivo_fisso: true })} />
        ) : (
          <>
            <Mete p={p} peso={peso} metti={ritmo_kg => metti({ ritmo_kg })} apri={apri} />
            <Consiglio
              x={conto}
              p={p}
              peso={peso}
              energia={p.energia_kcal}
              proteine={p.proteine_g}
              apri={apri}
              metti={v =>
                metti({
                  energia_kcal: v.energia ?? conto?.energia,
                  proteine_g: v.proteine ?? conto?.proteine,
                  ...(v.energia == null && conto ? { ritmo_kg: conto.ritmo } : {}),
                })
              }
            />
          </>
        )}
      </div>
      <div className="modulo griglia">
        {livello !== 'manuale' && (
          <>
            {!conto && campo('energia_kcal', 'Energia', 'kcal')}
            {!conto && campo('proteine_g', 'Proteine', 'g')}
            {campo('carboidrati_g', 'Carboidrati', 'g')}
            {campo('grassi_g', 'Grassi', 'g')}
          </>
        )}
        {campo('altezza_cm', 'Altezza', 'cm')}
        {campo('anno_nascita', 'Nato nel', '')}
        {campo('peso_meta', 'Peso meta', 'kg')}
        <label>
          Sesso
          <select
            id="p-sesso"
            value={p.sesso ?? ''}
            onChange={e =>
              void a.metti('profilo', 'io', { ...p, sesso: (e.target.value || undefined) as Profilo['sesso'] })
            }>
            <option value="">–</option>
            <option value="f">Donna</option>
            <option value="m">Uomo</option>
          </select>
        </label>
        {p.sesso === 'f' && (
          <label className="interruttore tutto">
            <span>Sono incinta o allatto</span>
            <input
              type="checkbox"
              role="switch"
              checked={!!p.gravidanza}
              onChange={e => metti({ gravidanza: e.target.checked || undefined })}
            />
          </label>
        )}
        <label className="interruttore tutto">
          <span>
            <b>Contare può farmi male</b>
            <small>
              Per chi ha, o ha avuto, un disturbo alimentare: niente obiettivo di calorie e nessuna proposta di
              dimagrire.
            </small>
          </span>
          <input
            id="p-delicato"
            type="checkbox"
            role="switch"
            checked={!!p.delicato}
            onChange={e =>
              metti(
                e.target.checked
                  ? {
                      delicato: true,
                      livello: undefined,
                      ritmo_kg: 0,
                      energia_kcal: undefined,
                      obiettivo_fisso: undefined,
                      peso_meta: undefined,
                    }
                  : { delicato: undefined },
              )
            }
          />
        </label>
        {livello === 'rapido' && (
          <label className="tutto">
            Quanto ti muovi
            <select
              id="p-att"
              value={p.attivita ?? ''}
              onChange={e => void a.metti('profilo', 'io', { ...p, attivita: Number(e.target.value) || undefined })}>
              <option value="">–</option>
              {ATTIVITA.map(x => (
                <option key={x.k} value={x.k}>
                  {x.nome}, {x.dice}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="tutto allergie">
          <span>Allergie o intolleranze</span>
          <div className="pastiglie">
            {ALLERGENI.map(x => {
              const si = !!p.allergie?.includes(x.k);
              return (
                <button
                  type="button"
                  key={x.k}
                  aria-pressed={si}
                  onClick={() =>
                    void a.metti('profilo', 'io', {
                      ...p,
                      allergie: si ? p.allergie!.filter(y => y !== x.k) : [...(p.allergie ?? []), x.k],
                    })
                  }>
                  {x.nome}
                </button>
              );
            })}
          </div>
        </div>
        <label className="tutto">
          Direzione
          <textarea
            id="p-dir"
            key={p.direzione}
            rows={2}
            defaultValue={p.direzione}
            onBlur={e => {
              if (e.target.value !== (p.direzione ?? ''))
                void a.metti('profilo', 'io', { ...p, direzione: e.target.value });
            }}
          />
        </label>
      </div>
      <div className="ricordi">
        {a.a.tutte('ricordo').map(r => (
          <span key={r.id}>
            {r.d.testo}
            <button aria-label="Dimentica" onClick={() => void a.togli('ricordo', r.id, 'Ricordo')}>
              <X size={14} />
            </button>
          </span>
        ))}
      </div>
      <form
        className="correggi"
        onSubmit={e => {
          e.preventDefault();
          if (t.trim()) {
            void a.metti('ricordo', nuovoId(), { testo: t.trim() });
            setT('');
          }
        }}>
        <input id="ricordo" value={t} onChange={e => setT(e.target.value)} placeholder="Una cosa da sapere sempre" />
        <button className="tondo invia" aria-label="Aggiungi" disabled={!t.trim()}>
          <Plus size={20} />
        </button>
      </form>
    </Gruppo>
  );
}

function SiRipete() {
  const a = useApp();
  const l = a.a.tutte('ripete');
  return l.length ? (
    <Gruppo t="Si segna da solo" nota="Vale per oggi e ieri: se non apri Ciba per giorni, non inventa quelli in mezzo.">
      <div className="ricordi">
        {l.map(r => (
          <span key={r.id}>
            {r.d.titolo}, {giorniDetti(r.d.giorni)} alle {r.d.ora}
            <button
              aria-label={`Non segnare più ${r.d.titolo}`}
              onClick={() => void a.togli('ripete', r.id, r.d.titolo)}>
              <X size={14} />
            </button>
          </span>
        ))}
      </div>
    </Gruppo>
  ) : null;
}

/** Tre passi, ognuno col suo pulsante: Ciba legge, la band scrive, e qui si vede se arriva qualcosa. */
function Corpo() {
  const a = useApp();
  const [s, setS] = useState<{ c_e: boolean; dati: number; tutti: number; sfondo: boolean } | null>(null);
  const [ci, setCi] = useState<{ app: string; nome: string; scrive: boolean }[]>([]);
  const [aperta, setAperta] = useState<string | null>(null);
  const [cerca, setCerca] = useState(false);
  const oggi = giornoDi(new Date());
  const guarda = () =>
    nativo<NonNullable<typeof s>>('salute', { azione: 'stato' })
      .then(setS)
      .catch(() => setS({ c_e: false, dati: 0, tutti: 0, sfondo: false }));
  const leggi = async (giorni: number) => {
    setCerca(true);
    await a.corpo(giorni);
    setCerca(false);
    void a.sincronizza();
  };
  useEffect(() => {
    void guarda();
    void a.appCorpo().then(l => {
      setCi(l);
      setAperta(l.find(x => x.app === a.pref.fonti?.[0]?.app)?.app ?? l[0]?.app ?? null);
    });
    const v = () => {
      if (!document.hidden) void guarda();
    };
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, []);
  const collega = async () => {
    try {
      const r = await nativo<{ dati: number }>('salute', { azione: 'chiedi' });
      await guarda();
      if (!r.dati) return a.di('Nessun permesso dato: senza, l’app funziona lo stesso');
      await a.preferenze({ salute: true });
      await leggi(400);
    } catch (e) {
      errore(e);
    }
  };
  const apri = (cosa: string) => void nativo('apri', { cosa }).catch(errore);
  const righe = a.a
    .tutte('band')
    .filter(r => r.id.endsWith(DA_SALUTE))
    .sort((x, y) => x.id.localeCompare(y.id));
  const u = (k: 'passi' | 'sonno_min' | 'battito_ore' | 'kcal') => {
    const r = righe.filter(x => x.d[k] != null).at(-1);
    return r ? quantoFa(r.id.slice(0, 10), oggi) : null;
  };
  const legge = !!a.pref.salute && !!s?.dati;
  const arriva = [
    ['Passi', u('passi')],
    ['Sonno', u('sonno_min')],
    ['Battito', u('battito_ore')],
    ['Calorie di movimento', u('kcal')],
  ] as const;
  if (s && !s.c_e)
    return (
      <Gruppo t="Band e corpo">
        <p className="detto-da">
          Health Connect c’è da Android 14 in poi, e su questo telefono manca. Passi, sonno e peso possono entrare da un
          file: Dati e copie → Apri un file.
        </p>
      </Gruppo>
    );
  return (
    <Gruppo
      t="Band e corpo"
      nota="Health Connect è la parte di Android dove le app si scambiano i dati della salute. Restano sul telefono.">
      <ol className="passi-c">
        <li className={legge ? 'fatto' : ''}>
          <b>Ciba può leggere</b>
          <p>
            {legge
              ? `Permessi ${s!.dati} su ${s!.tutti}${s!.sfondo ? ', anche ad app chiusa' : ''}.`
              : 'Android ti mostra l’elenco: scegli «Consenti tutto».'}
          </p>
          <div className="fila">
            {!legge || s!.dati < s!.tutti ? (
              <button className={legge ? 'secondario' : 'principale'} onClick={() => void collega()}>
                {legge ? 'Permetti il resto' : 'Dai il permesso'}
              </button>
            ) : null}
            {legge && (
              <button className="secondario" onClick={() => void a.preferenze({ salute: false })}>
                Smetti di leggere
              </button>
            )}
          </div>
        </li>
        <li className={righe.some(r => r.d.sonno_min || r.d.battito_ore) ? 'fatto' : ''}>
          <b>L’app dell’orologio scrive</b>
          {ci.length > 1 && (
            <div className="pastiglie">
              {ci.map(x => (
                <button key={x.app} aria-pressed={aperta === x.app} onClick={() => setAperta(x.app)}>
                  {nomeFonte(x)}
                </button>
              ))}
            </div>
          )}
          {ci
            .filter(x => x.app === aperta)
            .map(x => {
              const n = APP_CORPO.find(y => y.app === x.app);
              return (
                <div key={x.app}>
                  <p>
                    {n
                      ? n.come
                      : x.scrive
                        ? 'Parla con Health Connect: nelle sue impostazioni accendi passi, sonno e battito.'
                        : 'Non dichiara Health Connect su questo telefono. Guarda nelle sue impostazioni; se non c’è, app come Health Sync fanno da ponte.'}
                  </p>
                  <button className="secondario" onClick={() => apri(x.app)}>
                    Apri {nomeFonte(x)}
                  </button>
                </div>
              );
            })}
          {!ci.length && (
            <p>Installa l’app della tua band o del tuo orologio: quasi tutte scrivono in Health Connect.</p>
          )}
          <details className="altro">
            <summary>Quali dispositivi vanno</summary>
            <dl className="campi">
              {APP_CORPO.map(x => (
                <div key={x.app}>
                  <dt>{x.nome}</dt>
                  <dd>{x.per}</dd>
                </div>
              ))}
            </dl>
            <p className="nota-g">
              Vale anche per un’app che non è in elenco, se scrive in Health Connect. Per tutto il resto c’è un file:
              Impostazioni → Dati e copie → Apri un file, con una colonna della data e passi, calorie attive, sonno,
              battito a riposo o peso.
            </p>
          </details>
        </li>
        <li className={righe.length ? 'fatto' : ''}>
          <b>Controlla che arrivi</b>
          {a.pref.fonti && a.pref.fonti.length > 0 && (
            <ul className="fonti">
              {a.pref.fonti.map(f => (
                <li key={f.app + (f.modello ?? '')}>
                  <Watch size={18} />
                  <span>
                    <b>{nomeDispositivo(f) ?? nomeFonte(f)}</b>
                    <small>
                      {nomeDispositivo(f) ? `con ${nomeFonte(f)}: ` : ''}
                      {f.cosa.join(', ')}. Ultimi dati {quantoFa(f.ultimo, oggi)}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {righe.length ? (
            <dl className="scheda-c">
              {arriva.map(([n, t]) => (
                <div key={n}>
                  <dt>{n}</dt>
                  <dd>{t ? `ultimi dati ${t === 'oggi' || t === 'ieri' ? `di ${t}` : t}` : 'ancora niente'}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>
              {legge
                ? 'Per ora in Health Connect non c’è niente da leggere: fai il passo 2 e sincronizza la band.'
                : 'Dopo i primi due passi qui vedi che cosa arriva.'}
            </p>
          )}
          {legge && a.erroriCorpo.length > 0 && (
            <p className="esito male">Non riesco a leggere tutto. {a.erroriCorpo.join('. ')}</p>
          )}
          <div className="fila">
            {legge && (
              <button className="secondario" disabled={cerca} onClick={() => void leggi(400)}>
                {cerca ? 'Leggo…' : 'Leggi adesso'}
              </button>
            )}
            <button className="secondario" onClick={() => apri('salute')}>
              Apri Health Connect
            </button>
          </div>
        </li>
      </ol>
    </Gruppo>
  );
}

/** Capire i pasti con l'app chiusa: su Honor e Huawei il sistema ferma le app, e va detto dove si cambia. */
function Chiusa() {
  const a = useApp();
  const [s, setS] = useState<{ ultimo: number; marca: string; avvisi: boolean } | null>(null);
  const guarda = () =>
    void nativo<NonNullable<typeof s>>('comeSfondo')
      .then(setS)
      .catch(() => {});
  useEffect(() => {
    guarda();
    const v = () => {
      if (!document.hidden) guarda();
    };
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, []);
  if (!s) return null;
  const ferma = /honor|huawei/i.test(s.marca);
  const q = s.ultimo ? new Date(s.ultimo) : null;
  const g = q ? quantoFa(giornoDi(q)) : '';
  const avvio = () =>
    void nativo<{ generica?: boolean }>('apri', { cosa: 'avvio' })
      .then(x => {
        if (x?.generica) a.di('Cerca «Batteria» o «Avvio» in questa pagina');
      })
      .catch(errore);
  return (
    <Gruppo t="Ad app chiusa">
      <p className="detto-da">
        {q
          ? `L’ultima volta ha lavorato da sola ${g === 'oggi' || g === 'ieri' ? `${g} alle ${oraDi(q)}` : g}.`
          : 'Finora non è mai riuscita a lavorare da sola.'}
        {ferma
          ? ' Il tuo telefono ferma le app chiuse per risparmiare batteria: per ricevere le stime come notifica va detto che Ciba può restare attiva.'
          : ''}
      </p>
      {ferma && (
        <>
          <ol className="passi-c">
            <li>
              <b>Apri «Avvio app»</b>
              <p>È la pagina di MagicOS che decide chi può lavorare in sottofondo.</p>
              <button className="secondario" onClick={avvio}>
                Apri Avvio app
              </button>
            </li>
            <li>
              <b>Cerca Ciba e spegni l’interruttore</b>
              <p>
                Si apre «Gestisci manualmente»: lascia accese tutte e tre le voci, soprattutto l’esecuzione in
                background.
              </p>
            </li>
            <li>
              <b>Fai una prova</b>
              <p>Tocca qui, poi esci dall’app: in pochi secondi arriva una notifica.</p>
              <Prova avvisi={s.avvisi} />
            </li>
          </ol>
        </>
      )}
      {!ferma && <Prova avvisi={s.avvisi} />}
    </Gruppo>
  );
}
const Prova = ({ avvisi }: { avvisi: boolean }) => (
  <button
    className="secondario"
    onClick={() =>
      void (async () => {
        if (!avvisi) await nativo('permessoAvvisi');
        await nativo('provaSfondo');
        app.di('Ora esci dall’app e aspetta la notifica');
      })().catch(errore)
    }>
    Prova
  </button>
);

/** Lo stesso cibo scritto in due modi: si vede quali, e si uniscono insieme. */
function Doppi() {
  const a = useApp();
  const l = doppioni(a.a);
  if (!l.length) return null;
  const fai = async () => {
    const r = unisci(a.a, l);
    const prima = r.map(x => a.a.righe.get(`${x.t}/${x.id}`)!);
    await a.scrivi(r);
    a.di(l.length === 1 ? 'Uniti' : `Uniti ${l.length} alimenti`, {
      nome: 'Annulla',
      fai: () => void a.scrivi(prima.map((x, i) => ({ ...x, agg: Math.max(Date.now(), r[i].agg + 1) }) as Riga)),
    });
  };
  return (
    <div className="doppi">
      <h3>Scritti in due modi</h3>
      <ul>
        {l.slice(0, 8).map(x => (
          <li key={x.via}>
            <s>{x.nomi[1]}</s> diventa <b>{x.nomi[0]}</b>
          </li>
        ))}
      </ul>
      {l.length > 8 && <p className="nota-g">E altri {l.length - 8}.</p>}
      <button className="secondario" onClick={() => void fai().catch(errore)}>
        {l.length === 1 ? 'Uniscili' : 'Uniscili tutti'}
      </button>
    </div>
  );
}
function Dati({ pc, ricarica }: { pc: StatoPc | null; ricarica: () => void }) {
  const a = useApp();
  const f = useRef<HTMLInputElement>(null);
  const oggi = giornoDi(new Date());
  const sb = statoBand(a.a, oggi);
  const apri = async (x: File) => {
    try {
      const t = await x.text();
      const tab = /^\s*[{[]/.test(t) ? null : leggiCsv(t);
      if (tab) {
        const r = [...righeBand({ days: tab.days, fonte: 'file' }), ...pesiDaFile(a.a, tab.pesi)];
        await a.scrivi(r);
        a.di(`Dal file: ${tab.days.length || tab.pesi.length} giorni`);
        return;
      }
      const d = JSON.parse(t);
      if (d?.ciba_copia && Array.isArray(d.righe)) {
        await a.scrivi(d.righe as Riga[]);
        a.di('Copia ripresa');
      } else if (Array.isArray(d?.days)) {
        const r = righeBand(d);
        await a.scrivi(r);
        a.di(`Band: ${r.length} giorni`);
      } else await a.importa(t);
    } catch (e) {
      errore(e instanceof SyntaxError ? new Error('Questo file non è leggibile') : e);
    }
  };
  return (
    <Gruppo
      t="Dati"
      nota={
        sb
          ? `Band: ${sb.giorni} giorni di dati, gli ultimi del ${dataMedia(dataDi(sb.ultimo))} (${quantoFa(sb.ultimo, oggi)}).`
          : undefined
      }>
      <Doppi />
      <p className="detto-da">
        {telefono
          ? 'Ogni giorno una copia va da sola in Documenti/Ciba, e resta anche se togli l’app.'
          : soloWeb
            ? 'I dati stanno solo in questo browser. Se cancelli i dati dei siti spariscono, e su iPhone Safari può toglierli dopo un po’ che non apri Ciba: aggiungila alla schermata Home e scarica una copia ogni tanto.'
            : 'Ogni giorno una copia va da sola accanto ai dati, più una al mese.'}
      </p>
      <DaAnalizzare />
      <div className="fila">
        <button
          className="secondario"
          onClick={() =>
            void salvaFile(`ciba-${oggi}.json`, JSON.stringify({ ciba_copia: 1, righe: [...a.a.righe.values()] }))
              .then(() => {
                a.di(telefono ? 'Salvato in Download' : 'Copia scaricata');
                return a.preferenze({ copiaFatta: oggi });
              })
              .catch(errore)
          }>
          <Download size={18} />
          Copia di tutto
        </button>
        <button
          className="secondario"
          onClick={() =>
            void salvaFile(
              `ciba-pasti-${oggi}.json`,
              JSON.stringify(
                {
                  ciba: 2,
                  pasti: a.a
                    .tutte('pasto')
                    .sort((x, y) => x.d.giorno.localeCompare(y.d.giorno))
                    .map(p => esporta(p.d, p.d.voci)),
                },
                null,
                1,
              ),
            )
              .then(() => a.di('Pasti esportati'))
              .catch(errore)
          }>
          <Download size={18} />
          Solo i pasti
        </button>
        <button className="secondario" onClick={() => f.current?.click()}>
          <Upload size={18} />
          Apri un file
        </button>
      </div>
      {!telefono && pc?.locale && (
        <label className="interruttore">
          <span>
            <b>Dati della band</b>
            <small>
              Passi, sonno e battito dal file indicato in configurazione, ognuno nel suo giorno. Quando la rimetti si
              aggiornano da soli. Spegnendolo si tolgono dall’app, il file resta.
            </small>
          </span>
          <input
            id="band"
            type="checkbox"
            role="switch"
            checked={!!pc.band}
            onChange={e => void chiama('/api/config', { band: e.target.checked }).then(ricarica).catch(errore)}
          />
        </label>
      )}
      <input
        ref={f}
        hidden
        type="file"
        accept="application/json,.json,text/plain,text/csv,.csv"
        onChange={e => {
          const x = e.target.files?.[0];
          if (x) void apri(x);
          e.target.value = '';
        }}
      />
    </Gruppo>
  );
}
