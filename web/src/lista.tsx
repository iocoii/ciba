// La lista della spesa: si scrive a casa, si spunta al supermercato, e alla fine quello che è nel carrello passa in casa.
import { tn } from '../../nucleo/lingua.ts';
import { useState } from 'react';
import { Check, Plus, Share2, ShoppingBasket, X } from 'lucide-react';
import { leggiSpesa } from '../../nucleo/dispensa.ts';
import { lista, listaDaCopiare } from '../../nucleo/lista.ts';
import type { Riga } from '../../nucleo/tipi.ts';
import { app, useApp } from './stato.ts';
import { n0 } from './pezzi.tsx';
import { copia, telefono, vibra } from './guscio.ts';

const quanto = (g?: number) =>
  !g ? '' : g >= 1000 ? `${String(Math.round(g / 100) / 10).replace('.', ',')} kg` : `${n0(g)} g`;

function Voce({ r }: { r: Riga<'lista'> }) {
  return (
    <li className={r.d.preso ? 'preso' : ''}>
      <button role="checkbox" aria-checked={!!r.d.preso} onClick={() => void app.spunta(r.id)}>
        <i>{r.d.preso && <Check size={17} strokeWidth={3} />}</i>
        <span>
          <b>{tn(r.d.nome)}</b>
          {(r.d.grammi || r.d.perche) && <small>{[quanto(r.d.grammi), r.d.perche].filter(Boolean).join(', ')}</small>}
        </span>
      </button>
      <button className="via" aria-label={`Togli ${r.d.nome} dalla lista`} onClick={() => void app.viaDallaLista(r.id)}>
        <X size={17} />
      </button>
    </li>
  );
}
async function condividi(testo: string) {
  // Su iPhone e in molti browser c'è il foglio di condivisione; altrove basta copiarla.
  if (!telefono && navigator.share && matchMedia('(pointer: coarse)').matches)
    return navigator.share({ title: 'Lista della spesa', text: testo }).catch(() => {});
  await copia(testo);
  app.di('Lista copiata');
}
export function Lista({ consigliate, metti }: { consigliate: number; metti: () => void }) {
  const a = useApp();
  const l = lista(a.a);
  const [t, setT] = useState('');
  const cose = leggiSpesa(t);
  const mancano = l.tutte.length - l.presi.length;
  return (
    <section className="lista" aria-label="La lista della spesa">
      <header>
        <h2>
          La lista
          {l.tutte.length > 0 && <small>{mancano ? `${mancano} da prendere` : 'hai preso tutto'}</small>}
        </h2>
        {mancano > 0 && (
          <button
            className="tondo"
            aria-label="Condividi la lista"
            onClick={() =>
              void condividi(listaDaCopiare(a.a)).catch(e => a.di((e as Error).message, undefined, 'errore'))
            }>
            <Share2 size={19} />
          </button>
        )}
      </header>
      <form
        onSubmit={e => {
          e.preventDefault();
          if (!cose.length) return;
          void a.inLista(cose);
          setT('');
        }}>
        <input
          id="in-lista"
          value={t}
          autoComplete="off"
          enterKeyHint="done"
          onChange={e => setT(e.target.value)}
          placeholder="Pane, 6 uova, insalata…"
          aria-label="Aggiungi alla lista"
        />
        <button className="tondo invia" aria-label="Aggiungi" disabled={!cose.length}>
          <Plus size={21} />
        </button>
      </form>
      {l.reparti.map(p => (
        <div key={p.k}>
          <h3>{p.nome}</h3>
          <ul>
            {p.righe.map(r => (
              <Voce key={r.id} r={r} />
            ))}
          </ul>
        </div>
      ))}
      {l.presi.length > 0 && (
        <div className="carrello">
          <h3>Nel carrello</h3>
          <ul>
            {l.presi.map(r => (
              <Voce key={r.id} r={r} />
            ))}
          </ul>
          <button className="principale" onClick={() => void a.finitaLaSpesa()}>
            <ShoppingBasket size={19} />
            Ho finito la spesa
          </button>
        </div>
      )}
      {!l.tutte.length && (
        <div className="lista-vuota">
          <p>Scrivi che cosa ti serve, oppure parti da quello che ti manca.</p>
          {consigliate > 0 && (
            <button
              className="secondario"
              onClick={() => {
                vibra(10);
                metti();
              }}>
              Metti i {consigliate} consigli qui sotto
            </button>
          )}
        </div>
      )}
    </section>
  );
}
