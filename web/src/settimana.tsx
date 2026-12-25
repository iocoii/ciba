// Il riepilogo della settimana: arriva la domenica sera, si può riaprire per qualunque settimana.
import { useMemo, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, ScanText } from 'lucide-react';
import { dataDi, giornoDi, spostaGiorno } from '../../nucleo/calcoli.ts';
import { inOre } from '../../nucleo/corpo.ts';
import { daRaccontare, frasi, lunediDi, settimana } from '../../nucleo/settimana.ts';
import { app, useApp } from './stato.ts';
import { dataBreve, Foglio, kcal, n0, n1 } from './pezzi.tsx';
import { Giorni, raccogli, Scheda, type Mira } from './grafici.tsx';
import { RigaConsiglio, Strisce, Troppo, Varieta } from './spesa.tsx';
import { SchedaInvio, SchedaNota } from './oggi.tsx';
import { telefono, vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

/** In «Oggi», dalla domenica sera al mercoledì, finché non l'hai aperto. */
export function RigaSettimana({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  const lun = daRaccontare(a.a);
  if (!lun || a.pref.settimanaVista === lun) return null;
  return (
    <button className="riga-corpo riga-settimana" onClick={() => apri({ tipo: 'settimana', lun })}>
      <span>
        <CalendarCheck size={18} />
        <b>La tua settimana</b>
        <small>{frasi(settimana(a.a, lun))[0]}</small>
      </span>
      <ChevronRight size={18} className="freccia" />
    </button>
  );
}
const titoloLettura = (lun: string) =>
  `Lettura dal ${dataBreve(dataDi(lun))} al ${dataBreve(dataDi(spostaGiorno(lun, 6)))}`;

export function FoglioSettimana({ lun: inizio, chiudi, apri }: { lun: string; chiudi: () => void; apri: Vai['apri'] }) {
  const a = useApp();
  const ver = a.versione();
  const oggi = giornoDi(new Date());
  const [lun, setLun] = useState(inizio);
  const [qui, setQui] = useState<number | null>(null);
  const mira: Mira = { qui, setQui };
  const s = useMemo(() => settimana(a.a, lun), [ver, lun]);
  const D = useMemo(
    () =>
      raccogli(
        a.a,
        s.giorni.map(g => g.giorno),
      ),
    [s],
  );
  const cambia = (n: number) => {
    vibra(6);
    setQui(null);
    setLun(spostaGiorno(lun, n * 7));
  };
  const meta = s.giorni.map(g => g.pasti > 0 && !g.completo);
  const diff = s.prima && s.proteine != null ? Math.round(s.proteine - s.prima.proteine) : null;
  const corrente = lunediDi(oggi);
  const titolo = titoloLettura(lun);
  const inv = a.invii.find(i => i.titolo === titolo);
  const nota = a.a
    .tutte('nota')
    .filter(x => x.d.domanda === titolo)
    .sort((x, y) => y.agg - x.agg)[0];
  const leggi = () => {
    if (nota) void app.scrivi([{ ...nota, via: true, agg: Date.now() }]);
    void app.leggiPeriodo(lun, s.a < oggi ? s.a : oggi, titolo);
  };
  const fatti = [
    [String(s.diversi), s.diversiPrima ? `cibi diversi, ${s.diversiPrima} la settimana prima` : 'cibi diversi'],
    s.kcal != null && [kcal(s.kcal), 'kcal al giorno'],
    s.acqua != null && [`${n1(s.acqua / 1000)} l`, 'bevuti al giorno'],
    s.caffeina != null && s.caffeina > 0 && [`${n0(s.caffeina)} mg`, 'di caffeina al giorno'],
    s.sonno != null && [inOre(s.sonno), 'di sonno a notte'],
    s.passi != null && [n0(s.passi), 'passi al giorno'],
    s.allenamenti > 0 && [String(s.allenamenti), s.allenamenti === 1 ? 'allenamento' : 'allenamenti'],
    s.peso && [
      `${n1(s.peso.kg)} kg`,
      s.peso.diff ? `${s.peso.diff > 0 ? '+' : '−'}${n1(Math.abs(s.peso.diff))} dall’ultima pesata` : 'peso',
    ],
  ].filter((x): x is string[] => !!x);
  return (
    <Foglio titolo="La tua settimana" chiudi={chiudi} alto>
      <div className="mese">
        <button className="tondo" aria-label="Settimana prima" onClick={() => cambia(-1)}>
          <ChevronLeft size={20} />
        </button>
        <b>
          {dataBreve(dataDi(lun))} – {dataBreve(dataDi(s.a))}
        </b>
        <button className="tondo" aria-label="Settimana dopo" disabled={lun >= corrente} onClick={() => cambia(1)}>
          <ChevronRight size={20} />
        </button>
      </div>
      {!s.segnati ? (
        <div className="vuoto">
          <p>In questa settimana non c’è niente di segnato.</p>
        </div>
      ) : (
        <>
          <p className="titolone">
            <b>{n0(s.proteine)} g</b> di proteine al giorno{s.rif.proteine ? ` su ${n0(s.rif.proteine)}` : ''}
            <small>
              {s.medie
                ? `Media ${s.completi === 1 ? 'dell’unico giorno completo' : `dei ${s.completi} giorni completi`}${s.segnati > s.completi ? `, su ${s.segnati} segnati` : ''}.`
                : `${s.segnati === 1 ? 'Un giorno segnato, e non è completo' : `${s.segnati} giorni segnati, nessuno completo`}: il numero vero è più alto.`}
              {diff ? ` ${diff > 0 ? '+' : '−'}${Math.abs(diff)} g rispetto alla settimana prima.` : ''}
            </small>
          </p>
          <div className="griglia-g">
            <Giorni
              nome="Proteine"
              u="g"
              v={D.somme.map(x => x?.proteine_g ?? null)}
              poco={meta}
              pocoDice="Chiari: giorni a metà, fuori dalla media."
              rif={s.rif.proteine}
              vuoto="Niente di segnato"
              D={D}
              mira={mira}
            />
            <Giorni
              nome="Energia"
              u="kcal"
              f={kcal}
              v={D.somme.map(x => x?.energia_kcal ?? null)}
              poco={meta}
              pocoDice="Chiari: giorni a metà, fuori dalla media."
              rifs={D.obiettivi}
              vuoto="Niente di segnato"
              D={D}
              mira={mira}
            />
          </div>
          <dl className="corpo-giorno">
            {fatti.map(([v, t]) => (
              <div key={t}>
                <dd>{v}</dd>
                <dt>{t}</dt>
              </div>
            ))}
          </dl>
          {(s.ripetuti.length > 0 || s.nuovi.length > 0) && (
            <div className="parole-s">
              {s.ripetuti.length > 0 && (
                <p>
                  <small>Quasi ogni giorno</small>
                  {s.ripetuti.slice(0, 5).map(c => (
                    <span key={c.nome}>
                      {c.nome}
                      <b>{c.giorni}</b>
                    </span>
                  ))}
                </p>
              )}
              {s.nuovi.length > 0 && (
                <p>
                  <small>Per la prima volta</small>
                  {s.nuovi.slice(0, 6).map(c => (
                    <span key={c}>{c}</span>
                  ))}
                </p>
              )}
            </div>
          )}
          <div className="griglia-g">
            {s.dieta.mancano.length > 0 && (
              <Scheda larga t="Che cosa è arrivato di meno">
                <Strisce l={s.dieta.mancano.slice(0, 3)} />
              </Scheda>
            )}
            <Troppo d={s.dieta} />
            <Varieta d={s.dieta} larga />
            <Scheda larga t="Una lettura più a fondo">
              {inv ? (
                <SchedaInvio i={inv} apri={apri} />
              ) : nota ? (
                <SchedaNota r={nota} />
              ) : (
                <p className="dettaglio">
                  Il modello legge i giorni uno per uno e dice che cosa si vede, con due o tre proposte.
                </p>
              )}
              <button className="secondario" disabled={!!inv} onClick={leggi}>
                <ScanText size={18} />
                {nota ? 'Rileggila' : 'Falla leggere'}
              </button>
            </Scheda>
          </div>
          {s.consigli.length > 0 && (
            <section className="gruppo">
              <h2>Per la prossima</h2>
              <div className="consigli">
                {s.consigli.map((c, i) => (
                  <RigaConsiglio key={c.p.id} c={c} n={i} corta />
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {telefono && (
        <label className="interruttore">
          <span>
            <b>Avvisami la domenica sera</b>
            <small>Una notifica sola a settimana, e solo se hai segnato almeno due giorni.</small>
          </span>
          <input
            id="riepilogo"
            type="checkbox"
            role="switch"
            checked={a.pref.riepilogo !== false}
            onChange={x => void a.preferenze({ riepilogo: x.target.checked })}
          />
        </label>
      )}
    </Foglio>
  );
}
