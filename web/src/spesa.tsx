// La spesa: la lista, un'idea su che cosa comprare, e quello che forse hai in casa, che è facoltativo e sparisce da solo.
import { minuscolo, tn } from '../../nucleo/lingua.ts';
import { useMemo, useRef, useState } from 'react';
import { Camera, Check, ClipboardPaste, Copy, Image as Img, Lightbulb, Minus, Plus, X } from 'lucide-react';
import { dataDi, giornoDi } from '../../nucleo/calcoli.ts';
import { quantoFa } from '../../nucleo/band.ts';
import { slug } from '../../nucleo/applica.ts';
import { daRicomprare, REPARTI, repartoDi } from '../../nucleo/lista.ts';
import { Lista } from './lista.tsx';
import { nomeCorto, soldi, spesa, type Dieta, type Mancanza } from '../../nucleo/spesa.ts';
import { allergieIn } from '../../nucleo/persona.ts';
import { app, useApp } from './stato.ts';
import type { InCasa as Cosa } from '../../nucleo/dispensa.ts';
import type { Vai } from './main.tsx';
import { SchedaInvio } from './oggi.tsx';
import { incollaSubito } from './json.tsx';
import { Barra, dataBreve, dataMedia, Foglio, kcal, n0, quanto } from './pezzi.tsx';
import { Scheda } from './grafici.tsx';
import { vibra } from './guscio.ts';

const euro = (x: number) => `${x.toFixed(2).replace('.', ',')} €`;
const e = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);

/** L'idea la dà un modello: qui si dice per quanti giorni e che cosa si vuole, il resto del prompt lo scrive il diario. */
function CheCosaCompro({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  const [t, setT] = useState(a.pref.menuTesto ?? '');
  const [attesa, setAttesa] = useState(false);
  const giorni = a.pref.menuGiorni ?? 5;
  const p = a.pref.pensata;
  const api = a.puoChiedere(),
    dentro = a.perApi('spesa');
  const [incolla, setIncolla] = useState(false);
  const cambiaGiorni = (n: number) => {
    vibra(6);
    void a.preferenze({ menuGiorni: n });
  };
  const chiedi = (dove: 'app' | 'chat') => {
    vibra(8);
    setAttesa(true);
    void a
      .chiediSpesa(t, giorni, dove)
      .then(() => setIncolla(dove === 'chat'))
      .catch(x => a.di((x as Error).message, undefined, 'errore'))
      .finally(() => setAttesa(false));
  };
  // Il prompt dice le allergie, ma un modello può sbagliare: qui si ricontrolla, e quello che non va non entra in lista da solo.
  const no = (x: string) => allergieIn(a.a.profilo(), x);
  const vietati = p?.cose.filter(c => no(c.nome).length) ?? [];
  const buone = p?.cose.filter(c => !no(c.nome).length) ?? [];
  const mancanti = buone.filter(c => !a.a.prendi('lista', slug(c.nome)));
  const costa = buone.reduce((x, c) => x + (c.prezzo ?? 0), 0);
  return (
    <section className="compro">
      <h2>Che cosa compro?</h2>
      <p>Una lista pensata su quanto consumi, su quello che compri di solito e su quello che hai già in casa.</p>
      <div className="chiedi-s">
        <textarea
          id="voglia"
          rows={2}
          value={t}
          onChange={x => setT(x.target.value)}
          placeholder="Per due, sui 40 €, niente forno, voglia di pesce…"
          aria-label="Che cosa vuoi questa volta"
        />
        <div className="passo">
          <button aria-label="Un giorno in meno" disabled={giorni <= 2} onClick={() => cambiaGiorni(giorni - 1)}>
            <Minus size={18} />
          </button>
          <b>{giorni} giorni</b>
          <button aria-label="Un giorno in più" disabled={giorni >= 14} onClick={() => cambiaGiorni(giorni + 1)}>
            <Plus size={18} />
          </button>
        </div>
      </div>
      <div className="sotto-c">
        <button className="principale" disabled={attesa} onClick={() => chiedi(dentro ? 'app' : 'chat')}>
          {dentro ? <Lightbulb size={19} /> : <Copy size={19} />}
          {attesa ? 'Ci sto pensando…' : dentro ? 'Fammi la lista' : 'Portalo nella tua chat'}
        </button>
        {api && (
          <button className="secondario" disabled={attesa} onClick={() => chiedi(dentro ? 'chat' : 'app')}>
            {dentro ? <Copy size={18} /> : <Lightbulb size={18} />}
            {dentro ? 'Usa la tua chat' : 'Chiedilo qui'}
          </button>
        )}
        {(!dentro || incolla) && (
          <button
            className="secondario"
            onClick={() => {
              vibra(8);
              void incollaSubito((testo, perche) => apri({ tipo: 'json', testo, perche }));
            }}>
            <ClipboardPaste size={18} />
            Incolla la risposta
          </button>
        )}
      </div>
      {p && (
        <article className="piano-s">
          <header>
            <h3>
              {p.dal === giornoDi(new Date()) ? 'La proposta di oggi' : `La proposta del ${dataMedia(dataDi(p.dal))}`}
            </h3>
            <button
              className="tondo"
              aria-label="Togli la proposta"
              onClick={() => void a.preferenze({ pensata: undefined })}>
              <X size={18} />
            </button>
          </header>
          {p.nota && <p>{p.nota}</p>}
          {REPARTI.map(r => ({ ...r, l: buone.filter(c => repartoDi(c.nome) === r.k) }))
            .filter(r => r.l.length)
            .map(r => (
              <div className="reparto-p" key={r.k}>
                <h4>{r.nome}</h4>
                <ul>
                  {r.l.map(c => {
                    const dentro = !!a.a.prendi('lista', slug(c.nome));
                    return (
                      <li key={c.nome}>
                        <button
                          aria-pressed={dentro}
                          onClick={() =>
                            void (dentro
                              ? a.viaDallaLista(slug(c.nome))
                              : a.inLista([{ nome: c.nome, grammi: c.grammi, perche: c.perche }]))
                          }>
                          <span>
                            <b>{c.nome}</b>
                            {(c.grammi || c.perche) && (
                              <small>{[c.grammi && `${n0(c.grammi)} g`, c.perche].filter(Boolean).join(', ')}</small>
                            )}
                          </span>
                          {dentro ? <Check size={18} strokeWidth={2.8} /> : <Plus size={18} />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          {vietati.length > 0 && (
            <p className="no-allergia">
              Non le metto in lista, per le tue allergie: {e(vietati.map(c => minuscolo(c.nome)))}
            </p>
          )}
          {costa > 0 && <p>Circa {euro(costa)}, a occhio.</p>}
          {buone.length > 0 && (
            <button
              className="principale"
              disabled={!mancanti.length}
              onClick={() => {
                void a.inLista(mancanti.map(c => ({ nome: c.nome, grammi: c.grammi, perche: c.perche })));
                document.querySelector('.spesa > .lista')?.scrollIntoView({ block: 'end', behavior: 'smooth' });
              }}>
              {mancanti.length ? <Plus size={19} /> : <Check size={19} />}
              {!mancanti.length
                ? 'È tutto in lista'
                : mancanti.length === 1
                  ? 'Metti in lista una cosa'
                  : `Metti in lista ${mancanti.length} cose`}
            </button>
          )}
        </article>
      )}
    </section>
  );
}

/** Quali gruppi ci sono stati, giorno per giorno. Le righe vuote dicono dove c'è spazio per cambiare. */
export function Varieta({ d, larga }: { d: Dieta; larga?: boolean }) {
  const a = useApp();
  const [sel, setSel] = useState<{ g: string; k: string; nome: string } | null>(null);
  const N = d.giorni.length;
  if (!N) return null;
  const cibi = sel
    ? [
        ...new Set(
          a.a
            .pastiDel(sel.g)
            .flatMap(p => p.d.voci)
            .filter(v => app.gruppo(v.nome) === sel.k)
            .map(v => nomeCorto(v.nome).toLowerCase()),
        ),
      ]
    : [];
  return (
    <Scheda
      larga={larga}
      t="Che cosa hai mangiato"
      dice={<small>{N === 1 ? 'un giorno segnato' : `${N} giorni segnati`}</small>}
      sotto={
        sel ? (
          <>
            <b>
              {dataBreve(dataDi(sel.g))}, {minuscolo(sel.nome)}:
            </b>{' '}
            {cibi.length ? e(cibi) : 'niente'}
          </>
        ) : (
          'Una colonna per ogni giorno segnato. Tocca per vedere che cosa c’era.'
        )
      }>
      <div className="varieta" style={{ '--c': N } as React.CSSProperties}>
        {d.gruppi.map(g => (
          <div key={g.k} className={g.volte ? '' : 'mai'}>
            <span>{g.nome}</span>
            <div className="punti">
              {g.quando.map((si, i) => (
                <button
                  key={i}
                  className={`${si ? 'si' : ''} ${sel?.k === g.k && sel.g === d.giorni[i] ? 'qui' : ''}`}
                  aria-label={`${g.nome}, ${dataMedia(dataDi(d.giorni[i]))}: ${si ? 'sì' : 'no'}`}
                  onClick={() => {
                    vibra(4);
                    setSel({ g: d.giorni[i], k: g.k, nome: g.nome });
                  }}>
                  <i />
                </button>
              ))}
            </div>
            <b>{g.volte || 'mai'}</b>
          </div>
        ))}
      </div>
      <div className="date-v">
        <span>{dataBreve(dataDi(d.giorni[0]))}</span>
        {N > 1 && <span>{dataBreve(dataDi(d.giorni.at(-1)!))}</span>}
      </div>
    </Scheda>
  );
}
export const Strisce = ({ l }: { l: Pick<Mancanza, 'k' | 'nome' | 'v' | 'rif' | 'u' | 'min' | 'max'>[] }) => (
  <>
    {l.map(m => (
      <div className="striscia" key={m.k}>
        <span>{m.nome}</span>
        <Barra v={m.v} max={m.rif} f={m.max ? { min: m.min!, max: m.max } : null} />
        <b>
          {m.max ? `${n0(m.min)}–${n0(m.max)}` : quanto(m.k, m.v)}
          <small>
            {' '}
            di {n0(m.rif)} {m.u}
          </small>
        </b>
      </div>
    ))}
  </>
);

const Cartellino = ({ c, apri }: { c: Cosa; apri: Vai['apri'] }) => (
  <span className={c.dice === 'c’è' ? 'si' : c.dice === 'forse c’è' ? 'forse' : 'poco'}>
    <button className="nome" onClick={() => apri({ tipo: 'comprato', id: c.id })}>
      <b>{tn(c.d.nome)}</b>
      {c.presto ? <small>preso {quantoFa(c.d.giorno)}</small> : c.dice !== 'c’è' && <small>{c.dice}</small>}
    </button>
    <button aria-label={`${c.d.nome} è finito`} onClick={() => void app.finito(c.id)}>
      <X size={16} />
    </button>
  </span>
);
const POCHI = 12;
/** Solo se si supera davvero: dice quanto e da dove viene, senza giudicare. */
export function Troppo({ d }: { d: Dieta }) {
  return d.troppo.length ? (
    <Scheda
      larga
      t="Più del consigliato"
      sotto={`Viene soprattutto da ${e([...new Set(d.troppo.flatMap(m => m.da))].slice(0, 4))}.${d.troppo.some(m => m.k === 'sodio_mg') ? ' Il sale che aggiungi a mano può non esserci: 1.000 mg di sodio sono 2,5 g di sale.' : ''}`}>
      {d.troppo.map(m => (
        <div className="striscia" key={m.k}>
          <span>{m.nome}</span>
          <Barra v={m.rif} max={m.v} />
          <b>
            {quanto(m.k, m.v)}
            <small>
              {' '}
              max {n0(m.rif)} {m.u}
            </small>
          </b>
        </div>
      ))}
    </Scheda>
  ) : null;
}
function InCasa({ casa, apri }: { casa: Cosa[]; apri: Vai['apri'] }) {
  const a = useApp();
  const [tutti, setTutti] = useState(false);
  const galleria = useRef<HTMLInputElement>(null);
  const presto = casa.filter(c => c.presto),
    altri = casa.filter(c => !c.presto);
  const mostra = tutti || altri.length <= POCHI + 2 ? altri : altri.slice(0, POCHI);
  return (
    <section className="gruppo in-casa">
      <h2>In casa, più o meno</h2>
      {presto.length > 0 && (
        <>
          <h3>Da usare per primi</h3>
          <div className="casa">
            {presto.map(c => (
              <Cartellino key={c.id} c={c} apri={apri} />
            ))}
          </div>
        </>
      )}
      {presto.length > 0 && altri.length > 0 && <h3>Il resto</h3>}
      {altri.length > 0 && (
        <div className="casa">
          {mostra.map(c => (
            <Cartellino key={c.id} c={c} apri={apri} />
          ))}
          {mostra.length < altri.length && (
            <button className="secondario" onClick={() => setTutti(true)}>
              Altre {altri.length - mostra.length}
            </button>
          )}
        </div>
      )}
      <p className="nota-g">
        {casa.length
          ? 'Quello che mangi si scala da solo, e dopo un po’ ogni cosa sparisce: non c’è niente da tenere aggiornato.'
          : 'Si riempie quando finisci una spesa, o da uno scontrino. Quello che mangi poi si scala da solo.'}
      </p>
      <div className="sotto-c">
        {a.conModello() && (
          <button className="secondario" onClick={() => galleria.current?.click()}>
            <Img size={18} />
            Foto di uno scontrino
          </button>
        )}
        <button
          className="secondario"
          onClick={() => {
            vibra(8);
            void incollaSubito((testo, perche) => apri({ tipo: 'json', testo, perche, spesa: true }), true);
          }}>
          <ClipboardPaste size={18} />
          Incolla da una chat
        </button>
      </div>
      <input
        ref={galleria}
        id="foto-scontrino"
        hidden
        type="file"
        accept="image/*"
        multiple
        onChange={x => {
          void a.scontrino([...(x.target.files ?? [])]);
          x.target.value = '';
        }}
      />
    </section>
  );
}

/** Una cosa comprata, da correggere se lo scontrino è stato letto male. */
export function FoglioComprato({ id, chiudi }: { id: string; chiudi: () => void }) {
  const a = useApp();
  const r = a.a.prendi('dispensa', id);
  if (!r) return null;
  const d = r.d;
  const cambia = (x: Partial<typeof d>) => void a.metti('dispensa', id, { ...d, ...x });
  const leggi = (t: string) => Number(t.replace(',', '.'));
  return (
    <Foglio titolo={tn(d.nome)} chiudi={chiudi}>
      <p className="detto-da">
        Preso {quantoFa(d.giorno)}
        {d.negozio ? `, da ${d.negozio}` : ''}. {d.circa ? 'Il peso è quello di una confezione normale.' : ''}
      </p>
      <div className="modulo griglia">
        <label className="tutto">
          Nome
          <input
            id="c-nome"
            defaultValue={d.nome}
            onBlur={e => {
              const n = e.target.value.trim();
              if (n && n !== d.nome) cambia({ nome: n });
            }}
          />
        </label>
        <label>
          Quanto
          <span className="campo">
            <input
              id="c-g"
              inputMode="decimal"
              key={d.grammi}
              defaultValue={d.grammi}
              onBlur={e => {
                const g = leggi(e.target.value);
                if (g > 0 && g !== d.grammi) {
                  const { circa: _, ...x } = d;
                  void a.metti('dispensa', id, { ...x, grammi: Math.round(g) });
                }
              }}
            />
            <small>g</small>
          </span>
        </label>
        <label>
          Pagato
          <span className="campo">
            <input
              id="c-p"
              inputMode="decimal"
              key={d.prezzo}
              defaultValue={d.prezzo?.toFixed(2).replace('.', ',') ?? ''}
              placeholder="–"
              onBlur={e => {
                const p = leggi(e.target.value);
                if (!e.target.value.trim() ? d.prezzo : p > 0 && p !== d.prezzo)
                  cambia({ prezzo: p > 0 ? p : undefined });
              }}
            />
            <small>€</small>
          </span>
        </label>
        <div className="ritmo tutto">
          <span>Sparisce dopo</span>
          <div className="passo">
            <button aria-label="Un giorno in meno" disabled={d.dura <= 1} onClick={() => cambia({ dura: d.dura - 1 })}>
              <Minus size={18} />
            </button>
            <b>
              {d.dura} {d.dura === 1 ? 'giorno' : 'giorni'}
            </b>
            <button aria-label="Un giorno in più" disabled={d.dura >= 60} onClick={() => cambia({ dura: d.dura + 1 })}>
              <Plus size={18} />
            </button>
          </div>
        </div>
      </div>
      <div className="fila fine-c">
        <button
          className="secondario"
          onClick={() => {
            chiudi();
            void a.finito(id);
          }}>
          È finito
        </button>
        <button
          className="secondario"
          onClick={() => {
            chiudi();
            void a.togli('dispensa', id, d.nome);
          }}>
          Toglilo
        </button>
      </div>
    </Foglio>
  );
}

/** Solo da prezzi letti davvero: senza scontrini questa parte non c'è. */
function Soldi() {
  const a = useApp();
  const v = a.versione();
  const s = useMemo(() => soldi(a.a), [v]);
  if (!s) return null;
  const l = s.proteine.slice(0, 5),
    max = Math.max(...l.map(p => p.euro));
  return (
    <Scheda
      larga
      t="Quanto hai speso"
      dice={
        <b>
          {euro(s.totale)}
          <small> in 30 giorni</small>
        </b>
      }
      sotto={`${s.volte === 1 ? 'Una spesa con i prezzi' : `${s.volte} spese con i prezzi`}: quello che non hai segnato non c’è.`}>
      {l.length > 1 && (
        <>
          <p className="dettaglio">Quanto ti costano 25 g di proteine</p>
          {l.map(p => (
            <div className="striscia" key={p.nome}>
              <span>{p.nome}</span>
              <Barra v={p.euro} max={max} />
              <b>{euro(p.euro)}</b>
            </div>
          ))}
        </>
      )}
    </Scheda>
  );
}

/** Quello che compra sempre e che ormai dovrebbe essere finito. */
function Ricompra() {
  const a = useApp();
  const v = a.versione();
  const l = useMemo(() => daRicomprare(a.a), [v]);
  if (!l.length) return null;
  return (
    <section>
      <h2>Forse è finito</h2>
      <div className="riprendi">
        {l.map(x => (
          <button key={x.nome} onClick={() => void a.inLista([{ nome: x.nome }])}>
            <Plus size={16} />
            {tn(x.nome)}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Prima la lista, poi che cosa metterci, poi che cosa c'è già. I grafici stanno in fondo, per chi li cerca. */
export function Spesa({ apri }: { apri: Vai['apri'] }) {
  const scatto = useRef<HTMLInputElement>(null);
  const a = useApp();
  const ver = a.versione();
  const oggi = giornoDi(new Date());
  const s = useMemo(() => spesa(a.a), [ver, oggi]);
  const d = s.dieta;
  const mostra: Pick<Mancanza, 'k' | 'nome' | 'v' | 'rif' | 'u' | 'min' | 'max'>[] = [
    ...(d.energia ? [{ k: 'energia_kcal' as const, nome: 'Energia', u: 'kcal', ...d.energia }] : []),
    ...d.macro,
    ...d.mancano.filter(m => !d.macro.some(x => x.k === m.k)).slice(0, 4),
  ];
  return (
    <div className="vista spesa">
      <header className="cima">
        <h1>Spesa</h1>
        {a.conModello() && (
          <button className="secondario" onClick={() => scatto.current?.click()}>
            <Camera size={18} />
            Scontrino
          </button>
        )}
        <input
          ref={scatto}
          id="scatta-scontrino"
          hidden
          type="file"
          accept="image/*"
          capture="environment"
          onChange={x => {
            void a.scontrino([...(x.target.files ?? [])]);
            x.target.value = '';
          }}
        />
      </header>
      {a.invii
        .filter(i => i.spesa)
        .map(i => (
          <SchedaInvio key={i.id} i={i} apri={apri} />
        ))}
      <Lista />
      <CheCosaCompro apri={apri} />
      <Ricompra />
      <InCasa casa={s.casa} apri={apri} />
      {d.giorni.length > 0 && (
        <details className="altro spesa-numeri">
          <summary>Che cosa mangi, e quanto spendi</summary>
          <div className="griglia-g">
            <Soldi />
            {d.giorni.length > 0 && (
              <>
                <Varieta d={d} larga />
                <Scheda
                  larga
                  t="Quanto arriva al giorno"
                  sotto="Stimato dai giorni segnati, a parità di calorie: un pasto dimenticato non diventa una carenza.">
                  <Strisce l={mostra} />
                </Scheda>
                <Troppo d={d} />
              </>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
