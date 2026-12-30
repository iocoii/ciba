// Quello che si nota nei numeri: uno alla volta in Oggi, tutti insieme in Andamento.
import { useMemo } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { giornoDi } from '../../nucleo/calcoli.ts';
import { daMostrare, segnali, type Segnale } from '../../nucleo/segnali.ts';
import { ciSta } from '../../nucleo/abitudini.ts';
import { app, useApp } from './stato.ts';
import { Scheda } from './grafici.tsx';
import { vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

export function useSegnali() {
  const a = useApp();
  const v = a.versione();
  const ora = Math.floor(Date.now() / 6e5);
  return useMemo(() => a.segnali(), [v, ora, a.pref.segnaAcqua, a.pref.segnaCaffe]);
}
function Azione({ s, apri }: { s: Segnale; apri: Vai['apri'] }) {
  const a = useApp();
  const attesa = a.invii.some(i => i.segnale === s.id && i.stato !== 'fermo');
  const oggi = giornoDi(new Date());
  if (!s.certo && !a.conModello()) return null;
  if (!s.certo)
    return (
      <button
        className="chiedi"
        disabled={attesa}
        onClick={() => {
          vibra(8);
          void a.interpreta(s);
        }}>
        <Sparkles size={16} />
        {attesa ? 'Ci sto pensando' : 'Chiedi al modello'}
      </button>
    );
  const f = s.apri;
  if (!f) return null;
  return (
    <button
      className="chiedi"
      onClick={() =>
        apri(
          f.tipo === 'pasto' || f.tipo === 'alimento'
            ? f
            : f.tipo === 'peso'
              ? { tipo: 'peso' }
              : { tipo: f.tipo, giorno: oggi },
        )
      }>
      {f.tipo === 'pasto'
        ? 'Apri il pasto'
        : f.tipo === 'alimento'
          ? 'Vedi i valori'
          : f.tipo === 'peso'
            ? 'Segna il peso'
            : 'Apri'}
      <ArrowRight size={16} />
    </button>
  );
}
/** In Oggi una cosa sola, la più importante. Chiusa, per un po' non torna. */
export function UnSegnale({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  const l = useSegnali();
  // Un dubbio che nessuno può sciogliere non si mostra in prima pagina.
  // Se c'è già «che cosa ci sta a cena», le proteine della sera direbbero la stessa cosa.
  const doppio = a.conCiSta() && !!ciSta(a.a);
  const s = daMostrare(
    a.a,
    l.filter(x => (x.certo || a.conModello()) && !(doppio && x.id === 'sera-proteine')),
  )[0];
  if (!s || a.pref.segnali === false || a.invii.some(i => i.segnale === s.id)) return null;
  return (
    <article className={`segnale ${s.certo ? '' : 'incerto'} ${s.peso >= 90 ? 'forte' : ''}`} key={s.id}>
      <header>
        <b>{s.titolo}</b>
        <button
          className="tondo"
          aria-label="Ho letto"
          onClick={() => {
            vibra(5);
            void app.letto(s.id);
          }}>
          <X size={16} />
        </button>
      </header>
      <p>{s.testo}</p>
      <Azione s={s} apri={apri} />
    </article>
  );
}
export function TuttiSegnali({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  const l = useSegnali().filter(s => !/^(sera|strano|caffeina-oggi)/.test(s.id));
  const auto = a.pref.interpreta === true;
  return (
    <Scheda
      larga
      t="Che cosa si nota"
      sotto={
        a.conModello() && l.some(s => !s.certo)
          ? 'Dove c’è «Chiedi al modello» i numeri mostrano qualcosa ma non bastano a dire perché.'
          : undefined
      }>
      {l.length ? (
        <div className="segnali">
          {l.map(s => (
            <article key={s.id} className={s.certo ? '' : 'incerto'}>
              <b>{s.titolo}</b>
              <p>{s.testo}</p>
              <Azione s={s} apri={apri} />
            </article>
          ))}
        </div>
      ) : (
        <p className="dettaglio">
          Per ora niente di particolare. Le regole parlano solo quando hanno abbastanza giorni completi.
        </p>
      )}
      {a.conModello() && (
        <label className="interruttore">
          <span>
            <b>Fai interpretare da solo</b>
            <small>
              Quando i numeri lasciano un dubbio, Ciba chiede al modello senza aspettarti. Al massimo una volta ogni tre
              giorni.
            </small>
          </span>
          <input
            id="interpreta"
            type="checkbox"
            role="switch"
            checked={auto}
            onChange={e => void a.preferenze({ interpreta: e.target.checked })}
          />
        </label>
      )}
    </Scheda>
  );
}
