// La spesa consigliata: che cosa conviene comprare e perché. Quello che hai in casa è facoltativo, indicativo, e sparisce da solo.
import { useMemo, useRef, useState } from 'react';
import { Camera, Check, ClipboardPaste, Copy, Image as Img, Lightbulb, Minus, Plus, X } from 'lucide-react';
import { dataDi, giornoDi } from '../../nucleo/calcoli.ts';
import { quantoFa } from '../../nucleo/band.ts';
import { leggiSpesa } from '../../nucleo/dispensa.ts';
import { prodotto } from '../../nucleo/scaffale.ts';
import {
  listaTesto,
  nomeCorto,
  soldi,
  spesa,
  ultimoPrezzo,
  type Consiglio,
  type Dieta,
  type Mancanza,
} from '../../nucleo/spesa.ts';
import { app, useApp } from './stato.ts';
import type { InCasa as Cosa } from '../../nucleo/dispensa.ts';
import type { Vai } from './main.tsx';
import { SchedaInvio } from './oggi.tsx';
import { incollaSubito } from './json.tsx';
import { Barra, dataBreve, dataMedia, Foglio, kcal, n0, n1 } from './pezzi.tsx';
import { Scheda } from './grafici.tsx';
import { copia, vibra } from './guscio.ts';

const euro = (x: number) => `${x.toFixed(2).replace('.', ',')} €`;
const minu = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const e = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);

/** Una cosa da comprare: come si usa, che cosa porta. Il + dice che l'hai presa, ma non è obbligatorio. */
export function RigaConsiglio({ c, n = 0, corta }: { c: Consiglio; n?: number; corta?: boolean }) {
  const [aperta, setAperta] = useState(false);
  const x = c.porta[0];
  const prot = ((app.scaffale(c.p.id).proteine_g ?? 0) * c.p.g) / 100,
    kc = ((app.scaffale(c.p.id).energia_kcal ?? 0) * c.p.g) / 100;
  const costo = aperta ? ultimoPrezzo(app.a, c.p) : undefined;
  const num = x ? [`${n1(x.q)} ${x.u}`, x.nome] : prot >= 8 ? [`${n0(prot)} g`, 'proteine'] : [kcal(kc), 'kcal'];
  return (
    <article className={`riga-pasto consiglio ${aperta ? 'aperta' : ''}`} style={{ '--n': n } as React.CSSProperties}>
      <div className="fila-c">
        <button
          className="apri"
          aria-expanded={corta ? undefined : aperta}
          onClick={() => {
            if (corta) return;
            vibra(5);
            setAperta(!aperta);
          }}>
          <span className="testo">
            <b>{c.p.nome}</b>
            <small>{c.come}</small>
          </span>
          <span className="num">
            <b>{num[0]}</b>
            <small>{num[1]}</small>
          </span>
        </button>
        <button
          className="tondo prendi"
          aria-label={`Ho preso ${c.p.nome}`}
          onClick={() => void app.compra([{ nome: c.p.nome }])}>
          <Plus size={20} />
        </button>
      </div>
      {aperta && (
        <div className="dettagli">
          <p>
            Una porzione, {n0(c.p.g)} g:{' '}
            {[
              `${kcal(kc)} kcal`,
              `${n0(prot)} g di proteine`,
              ...c.porta.filter(y => y.k !== 'proteine_g').map(y => `${n1(y.q)} ${y.u} di ${y.nome}`),
            ].join(', ')}
            .{' '}
            {c.ultima
              ? `L’ultima volta l’hai segnato il ${dataMedia(dataDi(c.ultima))}.`
              : 'Finora non l’hai mai segnato.'}
            {costo
              ? ` L’ultima volta l’hai pagato ${euro(costo.prezzo!)}${costo.circa ? '' : ` per ${n0(costo.grammi)} g`}${costo.negozio ? `, da ${costo.negozio}` : ''}.`
              : ''}
          </p>
          <button className="link" onClick={() => void app.nonProporre(c.p.id, c.p.nome)}>
            Non propormelo più
          </button>
        </div>
      )}
    </article>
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
              {dataBreve(dataDi(sel.g))}, {minu(sel.nome)}:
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
export const Strisce = ({ l }: { l: Pick<Mancanza, 'k' | 'nome' | 'v' | 'rif' | 'u'>[] }) => (
  <>
    {l.map(m => (
      <div className="striscia" key={m.k}>
        <span>{m.nome}</span>
        <Barra v={m.v} max={m.rif} />
        <b>
          {m.k === 'energia_kcal' ? kcal(m.v) : n1(m.v)}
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
      <b>{c.d.nome}</b>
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
            {n1(m.v)}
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
  const [t, setT] = useState('');
  const [tutti, setTutti] = useState(false);
  const galleria = useRef<HTMLInputElement>(null);
  const manda = () => {
    const l = leggiSpesa(t);
    if (!l.length) return;
    void a.compra(l);
    setT('');
  };
  const presto = casa.filter(c => c.presto),
    altri = casa.filter(c => !c.presto);
  const mostra = tutti || altri.length <= POCHI + 2 ? altri : altri.slice(0, POCHI);
  return (
    <section className="gruppo in-casa">
      <h2>Forse in casa</h2>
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
      <form
        className="correggi"
        onSubmit={x => {
          x.preventDefault();
          manda();
        }}>
        <input
          id="spesa-fatta"
          value={t}
          onChange={x => setT(x.target.value)}
          placeholder="Pane, 6 uova, tonno…"
          aria-label="Che cosa hai comprato, se ti va"
          autoComplete="off"
        />
        <button className="tondo invia" aria-label="Aggiungi" disabled={!leggiSpesa(t).length}>
          <Plus size={20} />
        </button>
      </form>
      <div className="sotto-c">
        {a.conModello() && (
          <button className="secondario" onClick={() => galleria.current?.click()}>
            <Img size={18} />
            Foto dello scontrino
          </button>
        )}
        <button
          className="secondario"
          onClick={() => {
            vibra(8);
            void incollaSubito((testo, perche) => apri({ tipo: 'json', testo, perche, spesa: true }), true);
          }}>
          <ClipboardPaste size={18} />
          Incolla JSON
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
      <p className="nota-g">
        Solo se ti va. Quello che mangi si scala da solo, e dopo un po’ di giorni ogni cosa sparisce senza che tu faccia
        niente. La foto dello scontrino si cancella appena è letta.{' '}
        <button className="link" onClick={() => apri({ tipo: 'json', testo: '', perche: '', spesa: true })}>
          Fallo leggere a un’altra app
        </button>
      </p>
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
    <Foglio titolo={d.nome} chiudi={chiudi}>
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

const IDEE =
  'Dammi 3 idee per i prossimi pasti: una da fare subito con quello che forse ho in casa e due per variare un po’, partendo dai piatti che faccio già. Poca spesa e poco tempo. Non registrare niente.';
export function Spesa({ vaiOggi, apri }: { vaiOggi: () => void; apri: Vai['apri'] }) {
  const scatto = useRef<HTMLInputElement>(null);
  const a = useApp();
  const ver = a.versione();
  const oggi = giornoDi(new Date());
  const [quanti, setQuanti] = useState(6);
  const s = useMemo(() => spesa(a.a, new Date(), quanti), [ver, oggi, quanti]);
  const d = s.dieta;
  const scarti = a.a.tutte('scarto');
  const [copiata, setCopiata] = useState(false);
  const mostra: Pick<Mancanza, 'k' | 'nome' | 'v' | 'rif' | 'u'>[] = [
    ...(d.energia ? [{ k: 'energia_kcal' as const, nome: 'Energia', u: 'kcal', ...d.energia }] : []),
    ...d.macro,
    ...d.mancano.filter(m => !d.macro.some(x => x.k === m.k)).slice(0, 4),
  ];
  return (
    <div className="vista spesa">
      <header className="cima">
        <h1>Spesa</h1>
        {a.conModello() && (
          <button className="principale" onClick={() => scatto.current?.click()}>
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
      {d.giorni.length ? (
        <p className="frase">
          {d.mancano.length ? (
            <>
              {d.mancano.length === 1 ? 'Scarseggia' : 'Scarseggiano'}{' '}
              <b>{e(d.mancano.slice(0, 3).map(m => minu(m.nome)))}</b>.
            </>
          ) : (
            'Non manca niente di evidente.'
          )}
          {s.ripetuti.length > 0 && (
            <>
              {' '}
              {s.ripetuti.length === 1 ? 'Torna' : 'Tornano'} quasi sempre{' '}
              <b>{e(s.ripetuti.slice(0, 3).map(c => c.nome))}</b>.
            </>
          )}
          <small>
            {d.giorni.length === 1
              ? 'Conta un solo giorno segnato'
              : `Contano gli ultimi ${d.giorni.length} giorni segnati, dal ${dataMedia(dataDi(d.giorni[0]))} ${d.giorni.at(-1) === oggi ? 'a oggi' : `al ${dataMedia(dataDi(d.giorni.at(-1)!))}`}`}
            .{d.giorni.length < 5 ? ' Con qualche giorno in più i consigli diventano più tuoi.' : ''}
          </small>
        </p>
      ) : (
        <p className="frase">
          Per cominciare, cose che costano poco e stanno bene con tutto.
          <small>Appena segni qualche pasto, i consigli partono da quello che ti manca.</small>
        </p>
      )}
      <div className="consigli">
        {s.consigli.map((c, i) => (
          <RigaConsiglio key={c.p.id} c={c} n={i} />
        ))}
      </div>
      <div className="sotto-c">
        {quanti < 14 ? (
          <button
            className="secondario"
            onClick={() => {
              vibra(6);
              setQuanti(14);
            }}>
            Altre {14 - quanti}
          </button>
        ) : (
          <button className="secondario" onClick={() => setQuanti(6)}>
            Solo le prime
          </button>
        )}
        {a.conModello() && (
          <button
            className="secondario"
            onClick={() => {
              vibra(8);
              void a.manda(IDEE, [], oggi, undefined, 'Tre idee per i prossimi pasti');
              vaiOggi();
            }}>
            <Lightbulb size={18} />
            Idee per i pasti
          </button>
        )}
        {s.consigli.length > 0 && (
          <button
            className="secondario"
            onClick={() =>
              void copia(listaTesto(s.consigli))
                .then(() => {
                  vibra(10);
                  setCopiata(true);
                  setTimeout(() => setCopiata(false), 1800);
                })
                .catch(x => a.di((x as Error).message, undefined, 'errore'))
            }>
            {copiata ? <Check size={18} /> : <Copy size={18} />}
            {copiata ? 'Copiata' : 'Copia la lista'}
          </button>
        )}
      </div>
      <InCasa casa={s.casa} apri={apri} />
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
      {scarti.length > 0 && (
        <section className="gruppo">
          <h2>Non ti propongo</h2>
          <div className="ricordi">
            {scarti.map(r => (
              <span key={r.id}>
                {prodotto(r.id)?.nome ?? r.d.nome}
                <button
                  aria-label={`Proponi di nuovo ${r.d.nome}`}
                  onClick={() => void a.togli('scarto', r.id, r.d.nome)}>
                  <X size={16} />
                </button>
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
