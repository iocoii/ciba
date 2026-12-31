// La prima volta: pochi passi, quasi tutti saltabili. Serve a partire con un numero sensato e con qualcuno che capisca i pasti.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coffee,
  Droplet,
  Eye,
  FolderOpen,
  History,
  ShoppingBasket,
  Watch,
} from 'lucide-react';
import { ScegliAllergie } from './allergie.tsx';
import { ATTIVITA, daRicontrollare, etaDi, senzaPiano } from '../../nucleo/persona.ts';
import { piano, ritmoDa } from '../../nucleo/piano.ts';
import { ConChi, Consiglio, metaDi, Mete } from './piano.tsx';
import { AMano, Approfondito, ScegliLivello } from './livelli.tsx';
import { ScegliLingua } from './lingue.tsx';
import { haScelto, SceltaStima } from './scelta.tsx';
import { accendi, accesi, ScegliPromemoria } from './promemoria.tsx';
import { giornoDi } from '../../nucleo/calcoli.ts';
import type { Profilo, Riga } from '../../nucleo/tipi.ts';
import { app, useApp } from './stato.ts';
import { nativo, telefono, vibra } from './guscio.ts';
import { soloWeb, vaiA } from './vetrina.ts';
import type { Vai } from './main.tsx';

/** Solo a chi non ha ancora niente: chi ha già pasti o un profilo non la vede mai. */
export const serveInizio = () => {
  const p = app.a.profilo();
  return !p.iniziato && p.energia_kcal == null && !app.a.tutte('pasto').length;
};
const num = (t: string) => {
  const v = Number(t.replace(',', '.'));
  return t.trim() && Number.isFinite(v) && v > 0 ? v : undefined;
};
const Scelte = <T,>({
  l,
  v,
  metti,
  nome,
}: {
  l: { k: T; nome: string; dice?: string }[];
  v: T | undefined;
  metti: (x: T) => void;
  nome: string;
}) => (
  <div className={`scelte ${l[0].dice ? 'lunghe' : ''}`} role="radiogroup" aria-label={nome}>
    {l.map(x => (
      <button
        key={x.nome}
        type="button"
        role="radio"
        aria-checked={v === x.k}
        onClick={() => {
          vibra(5);
          metti(x.k);
        }}>
        <b>{x.nome}</b>
        {x.dice && <small>{x.dice}</small>}
      </button>
    ))}
  </div>
);

type Passo = 'ciao' | 'delicata' | 'tu' | 'muovi' | 'meta' | 'stima' | 'spesa' | 'promemoria';
const PASSI: Passo[] = ['ciao', 'delicata', 'tu', 'muovi', 'meta', 'stima', 'spesa', 'promemoria'];

export function Inizio({ apri, fatto }: { apri: Vai['apri']; fatto: () => void }) {
  const a = useApp();
  const [passo, setPasso] = useState(0);
  const [p, setP] = useState<Profilo>({ ritmo_kg: 0 });
  const [anno, setAnno] = useState(''),
    [alt, setAlt] = useState(''),
    [kg, setKg] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [salute, setSalute] = useState<boolean | null>(null);
  const [delicato, setDelicato] = useState<'no' | 'si' | 'boh' | undefined>(undefined);
  const [salta, setSalta] = useState(false);
  /** il corpo che ha confermato: cambiando un numero si richiede */ const [giusto, setGiusto] = useState('');
  /** il passo in cui ha detto di andare avanti anche se manca qualcosa */ const [chiedi, setChiedi] = useState(false);
  const [extra, setExtra] = useState<{ acqua?: boolean; caffe?: boolean; spesa?: boolean }>({});
  const [meta, setMeta] = useState('');
  const [mio, setMio] = useState<{ energia?: number; proteine?: number }>({});
  // Con la tastiera aperta la testata si stringe e la casella che si sta scrivendo resta in vista.
  const [alta, setAlta] = useState<number | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    let piena = innerHeight,
      larga = innerWidth;
    const misura = () => {
      if (innerWidth !== larga) [piena, larga] = [innerHeight, innerWidth];
      piena = Math.max(piena, innerHeight);
      const h = Math.min(innerHeight, v?.height ?? innerHeight);
      const scrive = /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '');
      setAlta(scrive && piena - h > 140 ? h : null);
      if (scrive) setTimeout(() => document.activeElement?.scrollIntoView({ block: 'nearest' }), 60);
    };
    v?.addEventListener('resize', misura);
    addEventListener('resize', misura);
    return () => {
      v?.removeEventListener('resize', misura);
      removeEventListener('resize', misura);
    };
  }, []);
  useEffect(() => {
    if (telefono)
      void nativo<{ c_e: boolean }>('salute', { azione: 'stato' })
        .then(x => setSalute(x.c_e))
        .catch(() => setSalute(false));
  }, []);
  const apriCopia = async (x: File) => {
    try {
      const d = JSON.parse(await x.text());
      if (!d?.ciba_copia || !Array.isArray(d.righe)) throw 0;
      await a.scrivi(d.righe as Riga[]);
      a.di('Il tuo diario è tornato');
    } catch {
      a.di('Questo file non è leggibile', undefined, 'errore');
    }
  };
  // Collegando un altro dispositivo arrivano i suoi dati: non c'è più niente da chiedere.
  useEffect(() => {
    if (!serveInizio()) fatto();
  }, [a.versione()]);
  const intero = useMemo<Profilo>(
    () => ({
      ...p,
      anno_nascita: num(anno),
      altezza_cm: num(alt),
      peso_meta: num(meta),
    }),
    [p, anno, alt, meta],
  );
  const eta = etaDi(intero);
  const peso = num(kg);
  // Cambiando il peso, il passo scelto resta la stessa percentuale.
  const prima = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (peso && peso >= 30) {
      const r = p.ritmo_kg ?? 0;
      if (r) setP(x => ({ ...x, ritmo_kg: ritmoDa(peso, r / (prima.current ?? 70)) }));
      prima.current = peso;
    }
  }, [peso]);
  const conto = piano(intero, peso);
  const dubbio = daRicontrollare(intero, peso);
  const corpo = `${anno}/${alt}/${kg}`;
  const aMano = p.livello === 'manuale';
  const chiudi = async () => {
    const e = aMano ? p.energia_kcal : (mio.energia ?? conto?.energia),
      q = aMano ? p.proteine_g : (mio.proteine ?? conto?.proteine);
    const pulito = Object.fromEntries(
      Object.entries({
        ...intero,
        ritmo_kg: aMano ? 0 : (conto?.ritmo ?? 0),
        ...(aMano && e ? { obiettivo_fisso: true } : {}),
        ...(conto?.freni.includes('meta-bassa') || !conto?.settimane ? { peso_meta: undefined } : {}),
      }).filter(([, v]) => v != null),
    ) as Profilo;
    const oggi = giornoDi(new Date());
    if (peso && peso > 20 && peso < 300) await a.metti('peso', oggi, { giorno: oggi, kg: Math.round(peso * 10) / 10 });
    await a.metti('profilo', 'io', {
      ...a.a.profilo(),
      ...pulito,
      ...(e ? { energia_kcal: Math.round(e) } : {}),
      ...(q ? { proteine_g: Math.round(q) } : {}),
      iniziato: true,
    });
    // Ha visto la domanda: non gliela si rifà in Oggi.
    await a.preferenze({
      spesa: !!extra.spesa,
      segnaAcqua: !!extra.acqua,
      segnaCaffe: !!extra.caffe,
      ...(a.pref.promemoria ? {} : { promemoria: [] }),
    });
    vibra(14);
    fatto();
  };
  const collegaSalute = async () => {
    try {
      const r = await nativo<{ dati: number }>('salute', { azione: 'chiedi' });
      if (!r.dati) return a.di('Nessun permesso dato: puoi farlo dopo, dalle Impostazioni');
      await a.preferenze({ salute: true });
      a.di('Collegato: leggo i tuoi giorni');
      void a.corpo(400);
    } catch (e) {
      a.di((e as Error).message, undefined, 'errore');
    }
  };
  const dopo = (id: string) => {
    const x = document.getElementById(`in-${{ anno: 'alt', alt: 'kg' }[id]}`) as HTMLInputElement | null;
    if (x && !x.value) x.focus();
    else if (x) x.select();
    else (document.activeElement as HTMLElement | null)?.blur();
  };
  const campo = (id: string, nome: string, u: string, v: string, set: (t: string) => void, ph: string) => (
    <label>
      {nome}
      <span className="campo">
        <input
          id={`in-${id}`}
          inputMode="decimal"
          value={v}
          placeholder={ph}
          enterKeyHint={id === 'kg' || id === 'meta' ? 'done' : 'next'}
          aria-invalid={chiedi && manca.some(m => m.id === `in-${id}`)}
          onChange={e => {
            const t = pulisci(e.target.value);
            set(t);
            // Scritto tutto l'anno o l'altezza si passa da soli alla casella dopo: a tastiera aperta è scomodo cercarla.
            if (t.length > v.length && t.length === { anno: 4, alt: 3 }[id]) dopo(id);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') dopo(id);
          }}
        />
        {u && <small>{u}</small>}
      </span>
    </label>
  );
  const niente = senzaPiano(intero, undefined, peso);
  const qui = PASSI[passo];
  /** Quello che serve per il consiglio e non c'è ancora. Non obbliga nessuno: si dice, e si può andare avanti. */
  const manca: { id?: string; nome: string }[] = (
    qui === 'tu'
      ? [
          !p.sesso && { nome: 'il sesso' },
          !num(anno) && { id: 'in-anno', nome: 'l’anno di nascita' },
          !num(alt) && { id: 'in-alt', nome: 'l’altezza' },
          !num(kg) && { id: 'in-kg', nome: 'il peso' },
        ]
      : qui !== 'muovi' || niente
        ? []
        : p.livello === 'preciso'
          ? [
              !p.lavoro && { nome: 'il lavoro o lo studio' },
              !!p.lavoro && p.lavoro !== 'nessuno' && !p.lavoro_ore && { id: 'l-ore', nome: 'le ore di lavoro' },
              !p.sport && { nome: 'lo sport' },
              !!p.sport && p.sport !== 'nessuno' && !p.sport_ore && { id: 'l-sport', nome: 'le ore di sport' },
            ]
          : aMano
            ? [
                !p.energia_kcal && { id: 'l-energia', nome: 'l’energia' },
                !p.proteine_g && { id: 'l-proteine', nome: 'le proteine' },
              ]
            : [p.attivita == null && { nome: 'quanto ti muovi' }]
  ).filter(m => !!m);
  const Riga = ({ I, t, s, fai, ok }: { I: typeof Watch; t: string; s: string; fai: () => void; ok?: boolean }) => (
    <button type="button" className="copia-riga" onClick={fai}>
      <I size={21} />
      <span>
        <b>{t}</b>
        <small>{s}</small>
      </span>
      <i className={ok ? 'fatto' : ''}>{ok ? <Check size={18} /> : <ArrowRight size={18} />}</i>
    </button>
  );
  const passi: { k: Passo; t: string; s: string; c: ReactNode; avanti: string }[] = [
    {
      k: 'ciao',
      t: 'Scrivi che cosa mangi. Ai numeri pensa Ciba.',
      s: 'Una frase, una foto o la voce. Le quantità le stima da sola, e tutto resta sui tuoi dispositivi: niente account.',
      avanti: 'Comincia',
      c: (
        <div className="esempi">
          <p>«pasta al tonno e una mela»</p>
          <p>«ieri sera pizza e birra»</p>
          <p>«che mi conviene mangiare adesso?»</p>
          <ScegliLingua />
        </div>
      ),
    },
    {
      k: 'delicata',
      t: 'Prima, una domanda delicata',
      s: 'Contare quello che si mangia ad alcune persone fa male. Meglio saperlo adesso.',
      avanti: delicato === 'si' ? 'Continua lo stesso' : 'Avanti',
      c: (
        <>
          <h2>Hai, o hai avuto, un disturbo alimentare?</h2>
          <Scelte
            nome="Hai, o hai avuto, un disturbo alimentare?"
            l={[
              { k: 'no' as const, nome: 'No' },
              { k: 'si' as const, nome: 'Sì, o forse' },
              { k: 'boh' as const, nome: 'Preferisco non dirlo' },
            ]}
            v={delicato}
            metti={setDelicato}
          />
          {delicato === 'si' && (
            <div className="perche-no">
              <h3>Allora pensaci bene, prima di usarla</h3>
              <p>
                Un diario come questo può riportare il pensiero fisso del cibo, il senso di colpa e la voglia di
                scendere ancora, anche quando stai meglio da tempo. Se qualcuno ti segue, parlane prima con lui o con
                lei. Se non ti segue nessuno, puoi cominciare da qui.
              </p>
              <ConChi apri={apri} />
            </div>
          )}
          {delicato === 'boh' && (
            <div className="perche-no">
              <p>Va bene. Se un giorno ti serve, qui c’è con chi parlarne.</p>
              <ConChi apri={apri} />
            </div>
          )}
          <p className="nota-g">La risposta non viene salvata e non cambia niente in Ciba.</p>
        </>
      ),
    },
    {
      k: 'tu',
      t: 'Qualcosa su di te',
      s: 'Serve a proporti quanto mangiare. Resta sui tuoi dispositivi.',
      avanti: 'Avanti',
      c: (
        <>
          <Scelte
            nome="Sesso"
            l={[
              { k: 'f' as const, nome: 'Donna' },
              { k: 'm' as const, nome: 'Uomo' },
            ]}
            v={p.sesso}
            metti={x => setP({ ...p, sesso: x, ...(x === 'm' ? { gravidanza: undefined } : {}) })}
          />
          <div className="modulo tre">
            {campo('anno', 'Nato nel', '', anno, setAnno, '2000')}
            {campo('alt', 'Altezza', 'cm', alt, setAlt, '170')}
            {campo('kg', 'Peso', 'kg', kg, setKg, '65')}
          </div>
          {p.sesso === 'f' && (eta == null || (eta >= 18 && eta < 55)) && (
            <div className="pastiglie">
              <button
                type="button"
                aria-pressed={!!p.gravidanza}
                onClick={() => setP({ ...p, gravidanza: !p.gravidanza })}>
                Sono incinta o allatto
              </button>
            </div>
          )}
        </>
      ),
    },
    {
      k: 'muovi',
      t: 'Quanto ti muovi',
      s: 'È quello che sposta di più il numero. Scegli quanto vuoi raccontare.',
      avanti: 'Avanti',
      c: (
        <>
          <ScegliLivello p={p} metti={livello => setP({ ...p, livello })} />
          {p.livello === 'preciso' ? (
            <Approfondito p={p} peso={peso} metti={x => setP(y => ({ ...y, ...x }))} />
          ) : aMano ? (
            <AMano p={p} metti={x => setP(y => ({ ...y, ...x }))} />
          ) : (
            <>
              <h2>Una giornata normale</h2>
              <Scelte
                nome="Quanto ti muovi"
                l={ATTIVITA.map(x => ({ ...x, k: x.k as number }))}
                v={p.attivita}
                metti={x => setP({ ...p, attivita: x })}
              />
            </>
          )}
        </>
      ),
    },
    {
      k: 'meta',
      t: senzaPiano(intero, undefined, peso)
        ? 'Prima di cominciare'
        : aMano
          ? 'Ultima cosa sul cibo'
          : 'Che cosa vuoi che succeda',
      s: senzaPiano(intero, undefined, peso) ? '' : 'Puoi cambiarlo quando vuoi.',
      avanti: 'Avanti',
      c: (
        <>
          {aMano && senzaPiano(intero, undefined, peso) !== 'grave' ? null : (
            <>
              <Mete
                p={intero}
                peso={peso}
                apri={apri}
                metti={r => {
                  setMio({});
                  setP({ ...p, ritmo_kg: r });
                }}
              />
              {conto && !!conto.ritmo && metaDi(p) !== 'fermo' && (
                <div className="modulo una">
                  {campo('meta', 'Un peso a cui vorresti arrivare, se ce l’hai', 'kg', meta, setMeta, '–')}
                </div>
              )}
              <Consiglio x={conto} p={intero} peso={peso} {...mio} metti={setMio} apri={apri} />
            </>
          )}
          <h2>
            Allergie o intolleranze <small>se ne hai</small>
          </h2>
          <ScegliAllergie p={p} metti={x => setP({ ...p, ...x })} />
          {(!!p.allergie?.length || !!p.allergie_mie?.length) && (
            <p className="nota-g">
              Non te li consiglia, e ti avvisa se compaiono in un pasto. È un aiuto, non un controllo: per un’allergia
              vale sempre l’etichetta.
            </p>
          )}
        </>
      ),
    },
    {
      k: 'stima',
      t: 'Chi stima i pasti',
      s: 'Cibi, calorie e margine d’errore li stima un’intelligenza artificiale. Scegli quale: ne basta una, e puoi averle tutte e due.',
      avanti: 'Avanti',
      c: (
        <>
          <SceltaStima apri={apri} />
          {!a.pronti().length && (
            <p className="nota-g spiega-senza">
              <b>Ciba ti mostra solo quello che puoi usare.</b> Senza un provider la casella per scrivere e le funzioni
              che ne hanno bisogno non ci sono. Compaiono da sole il giorno in cui ne colleghi uno.
            </p>
          )}
        </>
      ),
    },
    {
      k: 'spesa',
      t: 'Oltre al cibo, che cosa vuoi seguire?',
      s: 'Scegli quello che ti serve, anche niente. Il resto non si vede, e si cambia in Impostazioni, Consigli e funzioni.',
      avanti: 'Avanti',
      c: (
        <div className="scelte lunghe una" role="group" aria-label="Oltre al cibo, che cosa vuoi seguire?">
          {(
            [
              ['acqua', Droplet, 'Quanto bevi', 'Un tocco per ogni bicchiere, e vedi se basta'],
              ['caffe', Coffee, 'Caffè e caffeina', 'Quanta ne prendi, e fino a che ora non ti toglie sonno'],
              [
                'spesa',
                ShoppingBasket,
                'La spesa',
                'Una lista per reparti, con idee da quello che ti manca e quello che hai in casa',
              ],
            ] as const
          ).map(([k, I, nome, dice]) => (
            <button
              key={k}
              type="button"
              role="checkbox"
              aria-checked={!!extra[k]}
              onClick={() => {
                vibra(5);
                setExtra({ ...extra, [k]: !extra[k] });
              }}>
              <I size={22} />
              <span>
                <b>{nome}</b>
                <small>{dice}</small>
              </span>
              <i>{extra[k] && <Check size={16} strokeWidth={3} />}</i>
            </button>
          ))}
        </div>
      ),
    },
    {
      k: 'promemoria',
      t: 'Segnare un pasto è facile, ricordarsene meno',
      s: telefono
        ? 'Un promemoria all’ora giusta, che tace se quel pasto c’è già. Cambia gli orari, o spegnili.'
        : 'Scegli gli orari e mettili nel calendario: ti avvisa lui.',
      avanti: 'Ho finito',
      c: (
        <>
          <ScegliPromemoria />
          {telefono && !accesi().length && (
            <button type="button" className="principale" onClick={() => void accendi()}>
              Ricordameli tutti e quattro
            </button>
          )}
          {telefono && salute && (
            <div className="copie">
              <h2>
                Hai una band o un orologio? <small>facoltativo</small>
              </h2>
              <Riga
                I={Watch}
                t="Collega band o orologio"
                s="Passi, sonno e battito regolano l’obiettivo. Senza, quelle parti non si vedono"
                ok={!!a.pref.salute}
                fai={() => void collegaSalute()}
              />
            </div>
          )}
        </>
      ),
    },
  ];
  const x = passi[passo];
  const ultimo = passo === passi.length - 1;
  const posto = (k: Passo) => passi.findIndex(y => y.k === k);
  const scelta = x.k === 'stima';
  const vai = (n: number) => {
    setChiedi(false);
    setPasso(n);
  };
  const avanti = () => vai(salta && x.k === 'delicata' ? posto('stima') : passo + 1);
  const strano =
    x.k === 'tu' &&
    ((num(anno) != null && (eta! < 5 || eta! > 110)) ||
      (num(alt) != null && (num(alt)! < 80 || num(alt)! > 250)) ||
      (num(kg) != null && (num(kg)! < 20 || num(kg)! > 300)));
  const chiede = x.k === 'tu' && !strano && !!dubbio && giusto !== corpo;
  return (
    <div
      className={`inizio ${alta ? 'stretto' : ''}`}
      key={passo}
      style={alta ? { height: alta, bottom: 'auto' } : undefined}>
      <header>
        <div className="dove-sono" role="img" aria-label={`Passo ${passo + 1} di ${passi.length}`}>
          {passi.map((_, i) => (
            <i key={i} className={i <= passo ? 'si' : ''} />
          ))}
        </div>
        <h1>{x.t}</h1>
        <p>{x.s}</p>
      </header>
      <main>
        {x.c}
        {passo === 0 && soloWeb && (
          <button className="link" onClick={() => vaiA('esempio')}>
            <Eye size={17} /> Prima guarda un diario d’esempio
          </button>
        )}
        {passo === 0 &&
          (link == null ? (
            <button className="link" onClick={() => setLink('')}>
              <History size={17} /> Ho già usato Ciba
            </button>
          ) : (
            <div className="perche-no">
              <button className="secondario" onClick={() => file.current?.click()}>
                <FolderOpen size={18} /> Riprendi il mio diario
              </button>
              <p>
                {telefono
                  ? 'Si apre la cartella con le copie che Ciba salva ogni giorno: tocca «ciba-ultima».'
                  : 'Scegli la copia che avevi scaricato.'}
              </p>
              <input
                ref={file}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={e => {
                  const x = e.target.files?.[0];
                  e.target.value = '';
                  if (x) void apriCopia(x);
                }}
              />
              {!soloWeb && (
                <form
                  className="correggi"
                  onSubmit={e => {
                    e.preventDefault();
                    void a.collega(link);
                  }}>
                  <input
                    id="in-link"
                    value={link}
                    onChange={e => setLink(e.target.value)}
                    placeholder="O incolla il link del tuo computer"
                  />
                  <button className="tondo invia" aria-label="Collega" disabled={!link.trim()}>
                    <Check size={20} />
                  </button>
                </form>
              )}
            </div>
          ))}
        {scelta && !haScelto() && (
          <p className="nota-g">
            Imposta un provider o scegli la chat per cominciare. Si cambia quando vuoi dalle Impostazioni.
          </p>
        )}
        {chiede && (
          <div className="perche-no" role="alert">
            <p>
              <b>
                {dubbio === 'altezza'
                  ? `Un’altezza di ${alt} cm è rara. Hai scritto bene?`
                  : dubbio === 'basso'
                    ? `Con ${alt} cm, ${kg} kg è un peso molto basso. Hai scritto bene?`
                    : `Con ${alt} cm, ${kg} kg è un peso molto alto. Hai scritto bene?`}
              </b>
            </p>
            <div className="due-tasti">
              <button
                type="button"
                className="secondario"
                onClick={() => document.getElementById(dubbio === 'altezza' ? 'in-alt' : 'in-kg')?.focus()}>
                Lo correggo
              </button>
              <button type="button" className="secondario" onClick={() => setGiusto(corpo)}>
                Sì, è giusto
              </button>
            </div>
          </div>
        )}
        {strano && <p className="esito male">Uno di questi numeri non torna: ricontrollalo.</p>}
      </main>
      {chiedi && manca.length > 0 && (
        <div className="perche-no manca" role="alert">
          <p>
            <b>{`Manca ancora: ${manca.map(m => m.nome).join(', ')}.`}</b>{' '}
            {qui === 'tu'
              ? 'Senza, Ciba tiene il diario ma non può proporti quanto mangiare.'
              : aMano
                ? 'Senza, vedi quanto mangi ma non un obiettivo.'
                : 'Senza, il consiglio è più approssimativo.'}
          </p>
          <div className="due-tasti">
            <button type="button" className="secondario" onClick={avanti}>
              Avanti così
            </button>
            <button
              type="button"
              className="secondario"
              onClick={() => {
                setChiedi(false);
                const e = manca.find(m => m.id);
                if (e && manca[0] === e) document.getElementById(e.id!)?.focus();
                else document.querySelector('.inizio > main')?.scrollTo({ top: 0, behavior: 'smooth' });
              }}>
              Completo
            </button>
          </div>
        </div>
      )}
      <footer>
        {passo > 0 ? (
          <button
            className="tondo"
            aria-label="Indietro"
            onClick={() => vai(salta && scelta ? posto('delicata') : passo - 1)}>
            <ArrowLeft size={21} />
          </button>
        ) : (
          <button
            className="link"
            onClick={() => {
              setSalta(true);
              setPasso(1);
            }}>
            Salta le domande
          </button>
        )}
        <button
          className="principale"
          disabled={strano || (x.k === 'delicata' && !delicato) || (scelta && !haScelto())}
          onClick={() => {
            vibra(8);
            if (chiede) document.querySelector('.perche-no')?.scrollIntoView({ block: 'center' });
            else if (ultimo) void chiudi();
            else if (!passo) {
              setSalta(false);
              setPasso(1);
            } else if (manca.length && !chiedi) {
              // La tastiera si chiude, così si vede che cosa manca.
              (document.activeElement as HTMLElement | null)?.blur();
              setChiedi(true);
            } else if (!manca.length) avanti();
          }}>
          {x.avanti}
        </button>
      </footer>
    </div>
  );
}
const pulisci = (t: string) => t.replace(/[^\d.,]/g, '').slice(0, 6);
