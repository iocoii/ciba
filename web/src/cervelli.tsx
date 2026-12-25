// I fornitori che capiscono i pasti: quali sono, con che modello e chiave, in che ordine si usano e come stanno.
// DeepSeek non risponde alle pagine web: aperta da un link, Ciba non lo propone.
import { soloWeb } from './vetrina.ts';
import { useEffect, useState } from 'react';
import { ArrowUp, Check, ChevronRight, KeyRound, Laptop, Plus, Trash2 } from 'lucide-react';
import { CODEX } from '../../nucleo/casa.ts';
import { host, indirizzoBuono, LUNA, nomeCervello, type Cervello } from '../../nucleo/cervelli.ts';
import { FORNITORI, modelloBuono } from '../../nucleo/motori.ts';
import { giornoDi, nuovoId, oraDi } from '../../nucleo/calcoli.ts';
import { quantoFa } from '../../nucleo/band.ts';
import { app, useApp } from './stato.ts';
import { chiama } from './pc.ts';
import { telefono, vibra } from './guscio.ts';
import { Foglio } from './pezzi.tsx';
import type { Vai } from './main.tsx';

const quando = (t: number) => {
  const g = giornoDi(new Date(t));
  const q = quantoFa(g);
  return q === 'oggi' || q === 'ieri' ? `${q} alle ${oraDi(new Date(t))}` : q;
};
const secondi = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
type Tono = 'bene' | 'male' | 'spento' | 'nuovo';
function comeSta(c: Cervello, solo: boolean): { t: string; tono: Tono } {
  if (!c.acceso) return { t: 'Spento, non viene usato', tono: 'spento' };
  if (c.id === LUNA && telefono && !app.nodi.length) return { t: 'Nessun computer collegato', tono: 'spento' };
  const e = c.esito;
  if (!e) return { t: 'Mai usato finora', tono: 'nuovo' };
  if (e.ok)
    return { t: `Funziona. Ultima risposta ${quando(e.quando)}${e.ms ? `, in ${secondi(e.ms)}` : ''}`, tono: 'bene' };
  return {
    t: `${e.dice ?? 'Non risponde.'}${!solo && c.pausa && c.pausa > Date.now() ? ` Lo salto fino alle ${oraDi(new Date(c.pausa))}.` : ''}`,
    tono: 'male',
  };
}
const sotto = (c: Cervello) =>
  c.id === LUNA
    ? telefono
      ? app.nodi.map(n => n.nome).join(', ') || 'con Codex, dal tuo computer'
      : `Codex, ${c.modello}`
    : [c.modello || 'modello da scegliere', c.coda && `chiave …${c.coda}`].filter(Boolean).join(', ');

export function Cervelli({ apri, locale }: { apri: Vai['apri']; locale: boolean }) {
  const a = useApp();
  // Senza un computer collegato Luna non esiste, e non se ne parla.
  const l = a.cervelli().filter(c => c.id !== LUNA || !telefono || a.nodi.length > 0);
  const accesi = l.filter(c => c.acceso && (c.id !== LUNA || !telefono || a.nodi.length > 0));
  const chi = (c: Cervello) =>
    l.filter(x => nomeCervello(x) === nomeCervello(c)).length > 1
      ? `${nomeCervello(c)} con ${c.modello}`
      : nomeCervello(c);
  return (
    <>
      <ol className="cervelli">
        {l.map((c, i) => {
          const s = comeSta(c, accesi.length < 2);
          return (
            <li key={c.id} className={c.acceso ? '' : 'spento'}>
              <button
                className="apri"
                data-rotto={s.tono === 'male' || undefined}
                disabled={!telefono && !locale}
                onClick={() => apri({ tipo: 'cervello', id: c.id })}>
                <span className="posto">{c.id === LUNA ? <Laptop size={19} /> : <KeyRound size={19} />}</span>
                <span className="testo">
                  <b>
                    {nomeCervello(c)}
                    {i === 0 && accesi.length > 1 && c.acceso ? <em>il primo</em> : null}
                  </b>
                  <small>{sotto(c)}</small>
                  <small className={`come ${s.tono}`}>
                    <i />
                    {s.t}
                  </small>
                </span>
                <ChevronRight size={18} className="freccia" />
              </button>
              {i > 0 && (telefono || locale) && (
                <button
                  className="tondo"
                  aria-label={`Usa ${nomeCervello(c)} prima di ${nomeCervello(l[i - 1])}`}
                  onClick={() => {
                    vibra(6);
                    void a.ordinaCervelli(
                      l
                        .map(x => x.id)
                        .toSpliced(i, 1)
                        .toSpliced(i - 1, 0, c.id),
                    );
                  }}>
                  <ArrowUp size={19} />
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {(telefono || locale) && (
        <button className="secondario" onClick={() => apri({ tipo: 'cervello', id: null })}>
          <Plus size={18} />
          Imposta un provider API
        </button>
      )}
      {accesi.length > 0 && (
        <p className="nota-g">
          {accesi.length > 1
            ? `Si parte da ${chi(accesi[0])}. Se non risponde, ha finito la quota o rifiuta la chiave, tocca a ${chi(accesi[1])}${accesi.length > 2 ? ' e poi agli altri, in ordine' : ''}. Chi ha finito la quota viene saltato per mezz’ora. Se non risponde nessuno, il messaggio resta in coda e riparte da solo.`
            : 'Con un provider solo, se non risponde il messaggio resta in coda e riparte da solo. Aggiungine un altro per avere una riserva.'}{' '}
          La freccia cambia l’ordine.
        </p>
      )}
    </>
  );
}

export function FoglioCervello({ id, chiudi }: { id: string | null; chiudi: () => void }) {
  const a = useApp();
  const [bozza] = useState(() => `f-${nuovoId().slice(0, 8)}`);
  const mio = id ?? bozza;
  const c0 = a.cervelli().find(c => c.id === mio);
  const [f, setF] = useState(c0?.fornitore ?? '');
  const [base, setBase] = useState(c0?.base ?? '');
  const [k, setK] = useState('');
  const [cambiaK, setCambiaK] = useState(!c0?.coda);
  const [m, setM] = useState(c0?.modello ?? '');
  const [filtro, setFiltro] = useState('');
  const [lista, setLista] = useState<string[] | null>(null);
  const [dice, setDice] = useState<{ t: string; tono?: 'bene' | 'male' } | null>(null);
  const [fa, setFa] = useState(false);
  const F = FORNITORI.find(x => x.id === f);
  const indirizzo = (F?.base || base).trim();
  const pronta = !!c0?.coda && !cambiaK;
  const e = (x: unknown) => setDice({ t: (x as Error).message, tono: 'male' });
  // Con una chiave valida i modelli si vedono subito, senza doverne ricordare il nome.
  const cerca = async () => {
    if (!indirizzoBuono(indirizzo) || (!pronta && k.trim().length < 8)) return;
    setDice({ t: 'Chiedo quali modelli ha…' });
    try {
      const l = await a.modelliDi({ id: mio, fornitore: f, base: indirizzo, modello: m }, k.trim() || undefined);
      setLista(l);
      if (!m.trim() || !l.includes(m.trim())) setM(q => modelloBuono(l) || q);
      setDice(l.length ? null : { t: 'Non mi dice quali modelli ha: scrivi tu il nome.' });
    } catch (x) {
      setLista(null);
      e(x);
    }
  };
  useEffect(() => {
    if (id !== LUNA && c0?.coda) void cerca();
  }, []);
  const prova = async () => {
    setFa(true);
    setDice({ t: 'Provo una domanda breve…' });
    try {
      const ms = await a.provaCervello(mio);
      setDice({ t: `Funziona: ha risposto in ${secondi(ms)}.`, tono: 'bene' });
      return true;
    } catch (x) {
      e(x);
      return false;
    } finally {
      setFa(false);
    }
  };
  const salva = async () => {
    if (!indirizzoBuono(indirizzo)) return e(new Error('L’indirizzo deve cominciare con https://'));
    setFa(true);
    try {
      await a.salvaCervello(
        { id: mio, fornitore: f, base: indirizzo, modello: m.trim(), acceso: c0?.acceso ?? true },
        k.trim() || undefined,
      );
      setK('');
      setCambiaK(false);
      if (await prova()) setTimeout(chiudi, 1100);
      else setDice(d => ({ t: `Salvato, ma non risponde: ${d?.t ?? ''}`, tono: 'male' }));
      a.risveglia();
    } catch (x) {
      e(x);
    } finally {
      setFa(false);
    }
  };
  const annulla = () => {
    if (!c0) void a.scartaBozza(mio);
    chiudi();
  };
  const cambiato = !c0 || !!k.trim() || m.trim() !== c0.modello || indirizzo !== c0.base;
  const trovati = (lista ?? []).filter(x => x.toLowerCase().includes(filtro.toLowerCase()));
  const esito = dice && (
    <p className={`esito ${dice.tono ?? ''}`} role="status">
      {dice.t}
    </p>
  );
  if (CODEX && id === LUNA)
    return (
      <Foglio titolo="Luna" chiudi={chiudi} alto>
        <p className="detto-da">
          {telefono
            ? 'Passa dal tuo computer, quindi serve che sia acceso e raggiungibile.'
            : 'Passa da Codex con il tuo accesso ChatGPT: non serve una chiave.'}
        </p>
        {telefono ? (
          <dl className="scheda-c">
            {a.nodi.map(n => (
              <div key={n.id}>
                <dt>{n.nome}</dt>
                <dd>
                  {n.vivo ? 'collegato' : 'non raggiungibile adesso'}
                  {n.usa ? `. Usa ${n.usa}` : ''}
                </dd>
              </div>
            ))}
            {!a.nodi.length && (
              <div>
                <dt>Computer</dt>
                <dd>nessuno collegato</dd>
              </div>
            )}
          </dl>
        ) : (
          <CodexPc />
        )}
        {c0 && <Statistiche c={c0} />}
        {esito}
        <div className="fila">
          <button className="secondario" disabled={fa} onClick={() => void prova()}>
            Prova adesso
          </button>
        </div>
        {c0 && <Accendi c={c0} />}
      </Foglio>
    );
  return (
    <Foglio titolo={c0 ? nomeCervello(c0) : 'Imposta un provider API'} chiudi={annulla} alto>
      {!c0 && !f && <p className="detto-da">Scegli dove hai già un account, o dove vuoi crearlo.</p>}
      {!c0 && (
        <div className="pastiglie">
          {FORNITORI.filter(x => !soloWeb || x.id !== 'deepseek').map(x => (
            <button
              type="button"
              key={x.id}
              aria-pressed={f === x.id}
              onClick={() => {
                vibra(5);
                void a.scartaBozza(mio);
                setF(x.id);
                setM(x.modello);
                setK('');
                setLista(null);
                setDice(null);
              }}>
              {x.nome}
            </button>
          ))}
        </div>
      )}
      {f && (
        <form
          className="modulo"
          onSubmit={x => {
            x.preventDefault();
            void salva();
          }}>
          {!c0 && F?.dove && (
            <ol className="tre-passi tutto">
              <li>
                Apri{' '}
                <a href={`https://${F.dove}`} target="_blank" rel="noreferrer">
                  {F.dove}
                </a>{' '}
                ed entra col tuo account.
              </li>
              <li>Crea una chiave nuova («Create API key») e copiala: di solito si vede una volta sola.</li>
              <li>
                Incollala qui sotto.{' '}
                {telefono
                  ? 'Resta cifrata su questo telefono.'
                  : soloWeb
                    ? 'Resta in questo browser, non cifrata: usane una con un tetto di spesa e non farlo su un computer condiviso.'
                    : 'Resta su questo computer, in un file che può leggere solo il tuo utente.'}
              </li>
            </ol>
          )}
          {f === 'altro' && (
            <label className="tutto">
              Indirizzo
              <input
                id="cv-base"
                type="url"
                value={base}
                onChange={x => setBase(x.target.value)}
                placeholder="https://…/v1"
              />
            </label>
          )}
          {pronta ? (
            <div className="tutto chiave-c">
              <span>
                Chiave<b>…{c0!.coda}</b>
              </span>
              <button type="button" className="link" onClick={() => setCambiaK(true)}>
                Cambia
              </button>
            </div>
          ) : (
            <label className="tutto">
              {c0?.coda ? 'Chiave nuova' : 'Chiave'}
              <input
                id="cv-chiave"
                type="password"
                autoComplete="off"
                value={k}
                onChange={x => setK(x.target.value)}
                onBlur={() => void cerca()}
                placeholder={F?.dove ? `Si crea su ${F.dove}` : 'Incolla la chiave'}
              />
            </label>
          )}
          <label className="tutto">
            Modello
            <input
              id="cv-modello"
              value={m}
              autoCapitalize="off"
              onChange={x => setM(x.target.value)}
              placeholder={lista ? 'Sceglilo qui sotto' : 'Incolla la chiave e te li elenco'}
            />
          </label>
          {lista && lista.length > 0 && (
            <div className="tutto modelli">
              {lista.length > 12 && (
                <input
                  id="cv-filtro"
                  value={filtro}
                  onChange={x => setFiltro(x.target.value)}
                  placeholder={`Cerca fra ${lista.length} modelli`}
                  aria-label="Cerca un modello"
                />
              )}
              <div>
                {trovati.map(x => (
                  <button
                    type="button"
                    key={x}
                    aria-pressed={m === x}
                    onClick={() => {
                      vibra(5);
                      setM(x);
                    }}>
                    {x}
                    {m === x && <Check size={16} />}
                  </button>
                ))}
              </div>
              <small>Per le foto serve un modello che veda le immagini. Per il resto basta uno piccolo e veloce.</small>
            </div>
          )}
          {esito && <div className="tutto">{esito}</div>}
          <div className="fila">
            {cambiato ? (
              <button className="principale" disabled={fa || !m.trim() || (!pronta && !k.trim())}>
                Salva e prova
              </button>
            ) : (
              <button type="button" className="secondario" disabled={fa} onClick={() => void prova()}>
                Prova adesso
              </button>
            )}
          </div>
        </form>
      )}
      {c0 && (
        <>
          <Statistiche c={c0} />
          <Accendi c={c0} />
          <button
            className="secondario togli-c"
            onClick={() => {
              void a.togliCervello(c0.id).then(() => a.di(`${nomeCervello(c0)}: tolto, chiave cancellata`));
              chiudi();
            }}>
            <Trash2 size={18} />
            Togli provider e chiave
          </button>
        </>
      )}
    </Foglio>
  );
}
const Statistiche = ({ c }: { c: Cervello }) => (
  <dl className="scheda-c">
    {c.base && (
      <div>
        <dt>Indirizzo</dt>
        <dd>{host(c.base)}</dd>
      </div>
    )}
    <div>
      <dt>Messaggi capiti</dt>
      <dd>
        {c.usi ?? 0}
        {c.ultimo ? `, l’ultimo ${quando(c.ultimo)}` : ''}
      </dd>
    </div>
    <div>
      <dt>Come sta</dt>
      <dd>{comeSta(c, false).t}</dd>
    </div>
    {c.cieco && (
      <div>
        <dt>Foto</dt>
        <dd>questo modello non le vede: con una foto si usa un altro</dd>
      </div>
    )}
  </dl>
);
const Accendi = ({ c }: { c: Cervello }) => {
  const a = useApp();
  return (
    <label className="interruttore">
      <span>
        <b>Usalo</b>
        <small>Spento resta salvato, con la sua chiave, ma non riceve più niente.</small>
      </span>
      <input
        id="cv-acceso"
        type="checkbox"
        role="switch"
        checked={c.acceso}
        onChange={e => void a.accendiCervello(c.id, e.target.checked)}
      />
    </label>
  );
};
function CodexPc() {
  const a = useApp();
  const c = a.pc?.codex;
  const [m, setM] = useState(c?.modello ?? ''),
    [s, setS] = useState(c?.sforzo ?? 'low');
  return (
    <form
      className="modulo"
      onSubmit={e => {
        e.preventDefault();
        void chiama('/api/config', { codex: { modello: m, sforzo: s } })
          .then(() => {
            a.di('Salvato');
            return a.ricaricaPc();
          })
          .catch(x => a.di((x as Error).message, undefined, 'errore'));
      }}>
      <label>
        Modello
        <input id="cx-m" value={m} onChange={e => setM(e.target.value)} />
      </label>
      <label>
        Ragionamento
        <select id="cx-s" value={s} onChange={e => setS(e.target.value)}>
          <option value="low">Leggero</option>
          <option value="medium">Medio</option>
          <option value="high">Alto</option>
        </select>
      </label>
      {(m !== c?.modello || s !== c?.sforzo) && (
        <div className="fila">
          <button className="principale">Salva</button>
        </div>
      )}
    </form>
  );
}
