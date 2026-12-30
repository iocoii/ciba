import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardPaste, Copy, Clock, Download, Dumbbell, RotateCcw, X } from 'lucide-react';
import { dataDi, giornoDi, oraSolita, soliti, sommaPasti, spostaGiorno } from '../../nucleo/calcoli.ts';
import type { Nutriente, Profilo, Riga } from '../../nucleo/tipi.ts';
import { app, useApp, type Invio } from './stato.ts';
import { Curva } from './curva.tsx';
import { Contatori } from './bere.tsx';
import { GiornoCompleto, RigaCorpo } from './corpo.tsx';
import { CartaRiguardo, useRiguardo } from './riguardo.tsx';
import { allergieIn } from '../../nucleo/persona.ts';
import { bandDi } from '../../nucleo/band.ts';
import { buco, completo, obiettivo } from '../../nucleo/corpo.ts';
import { fasciaDi, fasciaGiorno, fasciaPasto, type Fascia } from '../../nucleo/margine.ts';
import { GuastoInOggi } from './guasti.tsx';
import { CiStaInOggi } from './cista.tsx';
import { ChiediPromemoria } from './promemoria.tsx';
import { fra, MiniMargine } from './fascia-margine.tsx';
import { dataLunga, Foto, kcal, maiusc, n0, Rulli } from './pezzi.tsx';
import { vibra } from './guscio.ts';
import { incollaSubito } from './json.tsx';
import { macroDi } from '../../nucleo/piano.ts';
import { UnSegnale } from './segnali.tsx';
import { composizione } from './componi.tsx';
import { RigaSettimana } from './settimana.tsx';
import type { Vai } from './main.tsx';

const MISURE: { k: Nutriente; nome: string; u: string; rif: (p: Profilo, energia: number | null) => number | null }[] =
  [
    { k: 'energia_kcal', nome: 'Energia', u: 'kcal', rif: (_, e) => e },
    { k: 'proteine_g', nome: 'Proteine', u: 'g', rif: p => p.proteine_g ?? null },
    { k: 'carboidrati_g', nome: 'Carbo', u: 'g', rif: (p, e) => macroDi(p, e).carboidrati ?? null },
    { k: 'grassi_g', nome: 'Grassi', u: 'g', rif: (p, e) => macroDi(p, e).grassi ?? null },
    { k: 'fibra_g', nome: 'Fibra', u: 'g', rif: (p, e) => macroDi(p, e).fibra },
  ];

export function Testata({
  giorno,
  setGiorno,
  apri,
}: {
  giorno: string;
  setGiorno: (g: string) => void;
  apri: Vai['apri'];
}) {
  const a = useApp();
  const [k, setK] = useState<Nutriente>('energia_kcal');
  const oggi = giornoDi(new Date());
  const pasti = a.a.pastiDel(giorno);
  const s = sommaPasti(pasti.map(p => p.d));
  const p = a.a.profilo();
  const m = MISURE.find(x => x.k === k)!;
  const ob = obiettivo(a.a, giorno);
  const rif = m.rif(p, ob.energia);
  const v = s.valori[k] ?? 0;
  const energia = k === 'energia_kcal';
  const ver = a.versione();
  const largo = useMemo(
    () =>
      fasciaGiorno(
        pasti.map(p => p.d),
        k,
      ),
    [ver, giorno, k],
  );
  const fasce = useMemo(
    () => new Map(pasti.map(p => [p.id, fasciaDi(p.d, k)] as const).filter((x): x is [string, Fascia] => !!x[1])),
    [ver, giorno, k],
  );
  const d = dataDi(giorno);
  const diff = Math.round((d.getTime() - dataDi(oggi).getTime()) / 864e5);
  const nome = diff === 0 ? 'Oggi' : diff === -1 ? 'Ieri' : maiusc(dataLunga(d).split(' ')[0].replace(',', ''));
  const adesso = giorno === oggi ? new Date().getHours() + new Date().getMinutes() / 60 : null;
  const da = useRef<{ x: number; y: number } | null>(null);
  const cambia = (n: number) => {
    if (giorno === oggi && n > 0) return;
    vibra(8);
    setGiorno(spostaGiorno(giorno, n));
  };
  return (
    <section className="testata">
      <div
        className="giorno"
        onPointerDown={e => {
          da.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={e => {
          const q = da.current;
          da.current = null;
          if (q && Math.abs(e.clientX - q.x) > 50 && Math.abs(e.clientY - q.y) < 40) cambia(e.clientX > q.x ? -1 : 1);
        }}>
        <button className="tondo" aria-label="Giorno prima" onClick={() => cambia(-1)}>
          <ChevronLeft size={22} />
        </button>
        <button className="nome" key={giorno} onClick={() => setGiorno(oggi)}>
          <b>{nome}</b>
          <span>
            {dataLunga(d)
              .split(' ')
              .slice(diff < -1 ? 1 : 0)
              .join(' ')}
          </span>
        </button>
        <button className="tondo" aria-label="Giorno dopo" disabled={giorno === oggi} onClick={() => cambia(1)}>
          <ChevronRight size={22} />
        </button>
      </div>
      <button
        className="grande"
        onClick={() => apri({ tipo: 'nutrienti', giorno })}
        aria-label={`${n0(v)} ${m.u} di ${m.nome}. Apri tutti i nutrienti`}>
        <Rulli v={k === 'energia_kcal' ? kcal(v) : n0(v)} />
        <span className="unita">
          <b>{m.u}</b>
          <small>
            {rif ? `${k === 'energia_kcal' ? '' : `${m.nome.toLowerCase()} `}su ${n0(rif)}` : m.nome.toLowerCase()}
            {s.parziali.has(k) && pasti.length ? ' · parziale' : ''}
          </small>
          {largo && n0(largo.min) !== n0(largo.max) && (
            <em>
              fra {energia ? kcal(largo.min) : n0(largo.min)} e {energia ? kcal(largo.max) : n0(largo.max)}
            </em>
          )}
        </span>
      </button>
      <Curva
        pasti={pasti}
        k={k}
        unita={m.u}
        rif={rif}
        adesso={adesso}
        fasce={fasce}
        suPasto={id => apri({ tipo: 'pasto', id })}
        evidenzia={id =>
          document
            .querySelectorAll('.riga-pasto')
            .forEach(e => e.classList.toggle('acceso', (e as HTMLElement).dataset.id === id))
        }
      />
      <div
        className="misure"
        role="tablist"
        aria-label="Che cosa guardare"
        style={{ '--qui': MISURE.findIndex(x => x.k === k) } as React.CSSProperties}>
        <i className="cursore" />
        {MISURE.map(x => (
          <button
            key={x.k}
            role="tab"
            aria-selected={x.k === k}
            onClick={() => {
              vibra(6);
              setK(x.k);
            }}>
            <span>{x.nome}</span>
            <b>{x.k === 'energia_kcal' ? kcal(s.valori[x.k] ?? 0) : n0(s.valori[x.k] ?? 0)}</b>
          </button>
        ))}
      </div>
    </section>
  );
}

export function SchedaInvio({ i, apri }: { i: Invio; apri?: Vai['apri'] }) {
  const attesa = i.stato === 'capisco';
  const [, batti] = useState(0);
  useEffect(() => {
    const t = setInterval(() => batti(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const sec = Math.round((Date.now() - i.creato) / 1000);
  const qui = useRef<HTMLElement>(null);
  useEffect(() => {
    const t = setTimeout(() => qui.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 260);
    return () => clearTimeout(t);
  }, []);
  const incolla = (
    <button
      className={i.stato === 'altrove' ? 'si' : undefined}
      onClick={() =>
        void incollaSubito(
          (testo, perche) => apri?.({ tipo: 'json', testo, perche, spesa: i.spesa, perInvio: i.id }),
          i.spesa,
          i.id,
        )
      }>
      <ClipboardPaste size={15} />
      Incolla la risposta
    </button>
  );
  return (
    <article ref={qui} className={`invio ${i.stato}`}>
      {i.foto[0] && <Foto id={i.foto[0]} className="mini" />}
      <div>
        <p className="detto">
          {i.spesa
            ? 'Scontrino'
            : (i.titolo ??
              (i.mostra
                ? `Completo: ${i.mostra}`
                : /^[^\n{]{5,60}:\n\s*[{`]/.test(i.testo)
                  ? 'JSON senza valori: li sto stimando'
                  : i.testo || (i.foto.length > 1 ? `${i.foto.length} foto` : 'Foto')))}
        </p>
        <p className="stato">
          {i.stato === 'altrove' ? (
            app.inChat() ? (
              'Aspetto la risposta della tua chat: copiala tutta, poi tocca qui sotto.'
            ) : (
              'Aspetto la risposta dell’altra chat: copiala e incollala qui.'
            )
          ) : attesa ? (
            <>
              <i className="onda" />
              {i.spesa
                ? sec < 5
                  ? 'Leggo le righe'
                  : 'Riconosco i cibi'
                : i.segnale
                  ? 'Guardo i tuoi giorni'
                  : i.periodo
                    ? 'Leggo i tuoi giorni'
                    : sec < 4
                      ? 'Leggo'
                      : sec < 12
                        ? 'Stimo le quantità'
                        : 'Calcolo i nutrienti'}
            </>
          ) : (
            <>
              {i.errore}
              {i.stato === 'coda' ? ' È al sicuro qui, riprovo da solo.' : ''}
            </>
          )}
        </p>
        {i.stato === 'altrove' && (
          <div className="azioni">
            {incolla}
            {app.puoChiedere() && <button onClick={() => void app.riprova(i.id)}>Fallo capire a Ciba</button>}
            <button aria-label="Scarta" onClick={() => void app.scartaInvio(i.id)}>
              <X size={16} />
            </button>
          </div>
        )}
        {!attesa && i.errore && (
          <div className="azioni">
            {/* Un errore della chiave non passa riprovando: si va dove si sistema. */}
            {['chiave', 'quota', 'modello', 'assente'].includes(i.causa ?? '') && (
              <button className="si" onClick={() => apri?.({ tipo: 'imp', k: 'stima' })}>
                {i.causa === 'modello'
                  ? 'Cambia modello'
                  : i.causa === 'quota'
                    ? 'Vedi il provider'
                    : 'Controlla la chiave'}
              </button>
            )}
            <button onClick={() => void app.riprova(i.id)}>
              <RotateCcw size={15} />
              Riprova
            </button>
            {/* La chat può averlo ricevuto lo stesso: la risposta si deve poter incollare. */}
            {i.chat && i.stato === 'fermo' && incolla}
            <button
              onClick={() => void app.portaAltrove(i.id).catch(e => app.di((e as Error).message, undefined, 'errore'))}>
              Usa un’altra chat
            </button>
            <button aria-label="Scarta" onClick={() => void app.scartaInvio(i.id)}>
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export function RigaPasto({ r, apri, n }: { r: Riga<'pasto'>; apri: Vai['apri']; n: number }) {
  const a = useApp();
  const s = sommaPasti([r.d]);
  const f = fasciaPasto(r.d),
    prot = fasciaDi(r.d, 'proteine_g');
  const corr = a.invii.find(i => i.pastoId === r.id);
  const nuovo = a.ultimoArrivo.includes(r.id);
  return (
    <article
      className={`riga-pasto ${nuovo ? 'nuovo' : ''} ${corr?.stato === 'capisco' ? 'cambia' : ''}`}
      data-id={r.id}
      style={{ '--n': n } as React.CSSProperties}>
      <button className="apri" onClick={() => apri({ tipo: 'pasto', id: r.id })}>
        <time>{r.d.ora}</time>
        <span className="testo">
          <b>{r.d.titolo}</b>
          <small>{r.d.voci.map(v => `${n0(v.grammi)} g ${v.nome.split(',')[0].toLowerCase()}`).join(', ')}</small>
        </span>
        {r.d.foto?.[0] && <Foto id={r.d.foto[0]} className="mini" />}
        <span className="num">
          <b>{kcal(s.valori.energia_kcal)}</b>
          {f && <MiniMargine f={f} />}
          <small>
            {corr?.mostra && corr.stato !== 'capisco' ? 'da completare' : `${fra(prot, s.valori.proteine_g)} g prot`}
          </small>
        </span>
      </button>
      {r.d.domanda && !corr && a.conModello() && (
        <div className="domanda">
          <span>
            {r.d.domanda.testo}
            <button
              className="lascia"
              aria-label="Va bene così"
              onClick={() => void app.pasto(r.id, { domanda: null })}>
              <X size={16} />
            </button>
          </span>
          {r.d.domanda.opzioni.map(o => (
            <button
              key={o}
              onClick={() => {
                vibra(8);
                void app.manda(`${r.d.domanda!.testo} ${o}`, [], r.d.giorno, r.id);
              }}>
              {o}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

export function SchedaNota({ r }: { r: Riga<'nota'> }) {
  const oggi = giornoDi(new Date());
  // Un consiglio con dentro una sua allergia non si dà. In un pasto già mangiato invece si avvisa e basta.
  const proposte = (r.d.proposte ?? []).filter(
    p =>
      !p.voci.some(v => allergieIn(app.a.profilo(), v.nome, app.a.prendi('alimento', v.alimento)?.d.allergeni).length),
  );
  return (
    <article className="nota">
      <header>
        <span>{r.d.domanda}</span>
        <button className="tondo" aria-label="Togli" onClick={() => void app.togli('nota', r.id, 'Risposta')}>
          <X size={16} />
        </button>
      </header>
      {r.d.risposta && <p>{r.d.risposta}</p>}
      {proposte.map((p, i) => {
        const s = sommaPasti([{ voci: p.voci } as never]).valori;
        return (
          <div className="proposta" key={i}>
            <div>
              <b>{p.titolo}</b>
              <small>{p.voci.map(v => `${n0(v.grammi)} g ${v.nome.split(',')[0].toLowerCase()}`).join(', ')}</small>
              {p.perche && <em>{p.perche}</em>}
            </div>
            <div className="num">
              <b>{kcal(s.energia_kcal)}</b>
              <small>{n0(s.proteine_g)} g prot</small>
            </div>
            <button onClick={() => void app.mangia(p.titolo, p.voci, oggi, p.margine, p.margini)}>L’ho mangiato</button>
          </div>
        );
      })}
    </article>
  );
}

/** Ieri è rimasto a metà: si finisce con un tocco, oppure si dice che va bene così e non lo chiede più. */
function Buco() {
  const a = useApp();
  const b = buco(a.a);
  if (!b || a.invii.some(i => i.stato !== 'fermo' && !i.spesa && !i.periodo)) return null;
  const sol = soliti(a.a, b.momento, b.giorno)
    .filter(s => s.r.d.momento === b.momento)
    .slice(0, 2);
  return (
    <article className="buco">
      <header>
        <b>Ieri manca {b.momento === 'cena' ? 'la cena' : 'il pranzo'}</b>
        <button className="tondo" aria-label="Lascialo a metà" onClick={() => void app.completo(b.giorno, false)}>
          <X size={16} />
        </button>
      </header>
      <div className="domanda larga">
        {sol.map(s => (
          <button key={s.r.id} onClick={() => void app.ripeti(s.r.d, b.giorno, b.momento, oraSolita(a.a, b.momento))}>
            {s.r.d.titolo}
          </button>
        ))}
        {a.conModello() && (
          <button onClick={() => composizione.scrivi(b.momento === 'cena' ? 'Ieri a cena ' : 'Ieri a pranzo ')}>
            {sol.length ? 'Altro' : 'Scrivilo'}
          </button>
        )}
        <button onClick={() => void app.completo(b.giorno, true)}>Non ho mangiato altro</button>
      </div>
    </article>
  );
}

export function Oggi({ giorno, apri }: { giorno: string; apri: Vai['apri'] }) {
  const a = useApp();
  const v = a.versione();
  const oggi = giornoDi(new Date());
  const righe = useMemo(
    () =>
      [
        ...a.a.pastiDel(giorno).map(r => ({ ora: r.d.ora, r })),
        ...a.a
          .tutte('attivita')
          .filter(x => x.d.giorno === giorno)
          .map(r => ({ ora: r.d.ora, r })),
        ...a.a
          .tutte('nota')
          .filter(x => x.d.giorno === giorno)
          .map(r => ({ ora: r.d.ora, r })),
      ].sort((x, y) => y.ora.localeCompare(x.ora) || y.r.agg - x.r.agg),
    [v, giorno],
  );
  const inv = a.invii.filter(i => !i.pastoId && !i.spesa && (i.giorno === giorno || giorno === oggi));
  const b = bandDi(a.a, giorno);
  const fine = completo(a.a, giorno);
  const cura = useRiguardo();
  const peso = a.a.prendi('peso', giorno)?.d.kg;
  const daBand = [
    b?.passi && [n0(b.passi), 'passi'],
    b?.sonno_min && [
      `${Math.floor(b.sonno_min / 60)} h ${String(b.sonno_min % 60).padStart(2, '0')}`,
      b.sonno_da ? `sonno, ${b.sonno_da} – ${b.sonno_a}` : 'sonno',
    ],
    b?.kcal && [n0(b.kcal), 'kcal di movimento'],
    b?.battito_riposo && [String(b.battito_riposo), 'battiti a riposo'],
    peso && [`${String(peso).replace('.', ',')} kg`, 'peso'],
  ].filter((x): x is string[] => !!x);
  return (
    <div className="elenco">
      {a.nuova && giorno === oggi && (
        <button className="novita" onClick={() => void a.aggiorna()}>
          <Download size={18} />
          <span>C’è una versione nuova di Ciba</span>
          <b>Aggiorna</b>
        </button>
      )}
      {giorno === oggi && <GuastoInOggi apri={apri} />}
      {giorno === oggi && cura && <CartaRiguardo r={cura} apri={apri} />}
      <Contatori giorno={giorno} apri={apri} />
      <RigaCorpo giorno={giorno} apri={apri} />
      {giorno === oggi && (
        <>
          <ChiediPromemoria apri={apri} />
          <RigaSettimana apri={apri} />
          <Buco />
          <CiStaInOggi />
          {!cura && <UnSegnale apri={apri} />}
        </>
      )}
      {inv
        .slice()
        .reverse()
        .map(i => (
          <SchedaInvio key={i.id} i={i} apri={apri} />
        ))}
      {righe.map(({ r }, n) =>
        r.t === 'pasto' ? (
          <RigaPasto key={r.id} r={r} apri={apri} n={n} />
        ) : r.t === 'nota' ? (
          <SchedaNota key={r.id} r={r} />
        ) : (
          <article key={r.id} className="riga-pasto attivita" style={{ '--n': n } as React.CSSProperties}>
            <div className="apri">
              <time>{r.d.ora}</time>
              <span className="testo">
                <b>{r.d.nome}</b>
                <small>{[r.d.minuti && `${n0(r.d.minuti)} min`, r.d.dettaglio].filter(Boolean).join(', ')}</small>
              </span>
              <Dumbbell size={18} className="segno" />
              <span className="num">
                {r.d.kcal ? (
                  <>
                    <b>{kcal(r.d.kcal)}</b>
                    <small>kcal spese</small>
                  </>
                ) : null}
                <button
                  className="tondo"
                  aria-label={`Togli ${r.d.nome}`}
                  onClick={() => void app.togli('attivita', r.id, r.d.nome)}>
                  <X size={16} />
                </button>
              </span>
            </div>
          </article>
        ),
      )}
      {!righe.length && !inv.length && (
        <div className="vuoto">
          <Clock size={22} />
          <p>
            {!a.conModello()
              ? 'Qui non c’è ancora niente. Racconta il pasto alla tua chat, copia la risposta e tocca «Incolla». Puoi anche dirle tutta la giornata in una volta: entrano tutti i pasti insieme.'
              : giorno === oggi
                ? 'Niente ancora per oggi. Scrivi come parli, per esempio «pasta al tonno e una mela»: alle quantità ci penso io. Se hai già un JSON, incollalo.'
                : 'In questo giorno non c’è niente. Puoi ancora aggiungerlo dalla casella qui sotto.'}
          </p>
        </div>
      )}
      {a.a.pastiDel(giorno).length > 0 && <GiornoCompleto giorno={giorno} {...fine} apri={apri} />}
      {a.pref.copiaGiorno && giorno < oggi && a.a.pastiDel(giorno).length > 0 && (
        <button className="secondario copia-giorno" onClick={() => void app.copiaGiorno(giorno)}>
          <Copy size={17} />
          Copia questi pasti in oggi
        </button>
      )}
      {daBand.length > 0 && (
        <dl className="corpo-giorno" aria-label="Corpo e movimento" onClick={() => apri({ tipo: 'corpo', giorno })}>
          {daBand.map(([v, t]) => (
            <div key={t}>
              <dd>{v}</dd>
              <dt>{t}</dt>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
