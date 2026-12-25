// I promemoria dei pasti. Sul telefono li manda Android, anche ad app chiusa, e tacciono se quel pasto c'è già. Nel browser si mettono nel calendario.
import { tn } from '../../nucleo/lingua.ts';
import { BellRing, CalendarPlus } from 'lucide-react';
import { ritocchi } from '../../nucleo/abitudini.ts';
import type { Momento } from '../../nucleo/tipi.ts';
import { app, useApp } from './stato.ts';
import { nativo, salvaFile, telefono } from './guscio.ts';
import { maiusc } from './pezzi.tsx';
import type { Vai } from './main.tsx';

export interface Promemoria {
  k: Momento;
  ora: string;
  si: boolean;
}
export const PROMEMORIA: Promemoria[] = [
  { k: 'colazione', ora: '08:30', si: true },
  { k: 'pranzo', ora: '13:30', si: true },
  { k: 'spuntino', ora: '17:00', si: true },
  { k: 'cena', ora: '20:30', si: true },
];
export const DOMANDA: Record<Momento, string> = {
  colazione: 'Che cosa hai mangiato a colazione?',
  pranzo: 'Che cosa hai mangiato a pranzo?',
  spuntino: 'Hai fatto uno spuntino?',
  cena: 'Che cosa hai mangiato a cena?',
};
export const accesi = () => (app.pref.promemoria ?? []).filter(p => p.si);

/** Accende i promemoria chiedendo il permesso ad Android. Se dice di no restano spenti, e lo si dice. */
export async function accendi(l: Promemoria[] = app.pref.promemoria?.length ? app.pref.promemoria : PROMEMORIA) {
  if (telefono) {
    const x = await nativo<{ si?: boolean }>('permessoAvvisi').catch(() => ({ si: false }));
    if (x?.si === false) {
      await app.preferenze({ promemoria: [] });
      app.di('Android non dà il permesso: si cambia nelle sue impostazioni, alla voce Notifiche', undefined, 'errore');
      return false;
    }
  }
  await app.preferenze({ promemoria: l.some(p => p.si) ? l : l.map(p => ({ ...p, si: true })) });
  return true;
}

/** Un evento al giorno per ogni pasto, con il suo avviso: funziona con qualunque calendario. */
export function calendario(l: Promemoria[], adesso = new Date()) {
  const g = `${adesso.getFullYear()}${String(adesso.getMonth() + 1).padStart(2, '0')}${String(adesso.getDate()).padStart(2, '0')}`;
  const timbro = `${adesso.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ciba//Promemoria//IT',
    ...l.flatMap(p => [
      'BEGIN:VEVENT',
      `UID:ciba-${p.k}@ciba`,
      `DTSTAMP:${timbro}`,
      `DTSTART:${g}T${p.ora.replace(':', '')}00`,
      'DURATION:PT5M',
      'RRULE:FREQ=DAILY',
      'TRANSP:TRANSPARENT',
      `SUMMARY:Ciba: ${tn(p.k)}`,
      `DESCRIPTION:${DOMANDA[p.k]}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${DOMANDA[p.k]}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function ScegliPromemoria() {
  const a = useApp();
  const l = a.pref.promemoria?.length ? a.pref.promemoria : PROMEMORIA.map(p => ({ ...p, si: !telefono }));
  const metti = async (i: number, x: Partial<Promemoria>) => {
    const n = l.map((p, j) => (j === i ? { ...p, ...x } : p));
    if (telefono && x.si && !accesi().length) await accendi(n);
    else await a.preferenze({ promemoria: n });
  };
  return (
    <div className="promemoria">
      {l.map((p, i) => (
        <div key={p.k} className={p.si ? 'si' : ''}>
          <b>{maiusc(tn(p.k))}</b>
          <input
            type="time"
            aria-label={`Ora del promemoria: ${tn(p.k)}`}
            value={p.ora}
            disabled={!p.si}
            onChange={e => /^\d{2}:\d{2}$/.test(e.target.value) && void metti(i, { ora: e.target.value })}
          />
          <label className="interruttore">
            <input
              type="checkbox"
              role="switch"
              aria-label={`Promemoria: ${tn(p.k)}`}
              checked={p.si}
              onChange={e => void metti(i, { si: e.target.checked })}
            />
          </label>
        </div>
      ))}
      <Ritocchi l={l} metti={n => void a.preferenze({ promemoria: n })} />
      {telefono ? (
        <p className="nota-g">Se quel pasto l’hai già segnato, il promemoria non arriva.</p>
      ) : (
        <>
          <button
            type="button"
            className="secondario"
            disabled={!l.some(p => p.si)}
            onClick={() =>
              void salvaFile('ciba-promemoria.ics', calendario(l.filter(p => p.si)), 'text/calendar').then(() =>
                a.preferenze({ promemoria: l }),
              )
            }>
            <CalendarPlus size={18} />
            Mettili nel calendario
          </button>
          <p className="nota-g">
            Aperta dal browser, Ciba non può avvisarti da sola: lo fa il calendario, ogni giorno a queste ore. Se cambi
            gli orari, togli i vecchi eventi.
          </p>
        </>
      )}
    </div>
  );
}
/** Gli orari che non somigliano a come mangia davvero: si propone, non si cambia da soli. */
function Ritocchi({ l, metti }: { l: Promemoria[]; metti: (l: Promemoria[]) => void }) {
  const a = useApp();
  const r = ritocchi(a.a, l);
  if (!r.length) return null;
  return (
    <div className="ritocchi">
      {r.map(x => (
        <p key={x.k}>
          {x.ora
            ? `Di solito segni ${ARTICOLO[x.k]} alle ${x.solita}: te lo ricorderei alle ${x.ora}.`
            : `In due settimane non hai mai segnato ${ARTICOLO[x.k]}: toglierei il promemoria.`}
        </p>
      ))}
      <button
        type="button"
        className="secondario"
        onClick={() =>
          metti(
            l.map(p => {
              const y = r.find(z => z.k === p.k);
              return !y ? p : y.ora ? { ...p, ora: y.ora } : { ...p, si: false };
            }),
          )
        }>
        Adattali a me
      </button>
    </div>
  );
}
const ARTICOLO: Record<Momento, string> = {
  colazione: 'la colazione',
  pranzo: 'il pranzo',
  spuntino: 'lo spuntino',
  cena: 'la cena',
};
/** A chi usava già Ciba si chiede una volta sola, in Oggi. */
export function ChiediPromemoria({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  if (!telefono || a.pref.promemoria) return null;
  return (
    <article className="buco">
      <header>
        <b>
          <BellRing size={18} /> Vuoi che ti ricordi i pasti?
        </b>
      </header>
      <p>Colazione, pranzo, spuntino e cena, all’ora che scegli tu. Se un pasto c’è già, non ti disturbo.</p>
      <div className="domanda larga">
        <button onClick={() => void accendi().then(si => si && apri({ tipo: 'imp', k: 'notifiche' }))}>
          Sì, scelgo gli orari
        </button>
        <button onClick={() => void a.preferenze({ promemoria: [] })}>No, grazie</button>
      </div>
    </article>
  );
}
