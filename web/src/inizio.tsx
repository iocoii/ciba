// La prima volta: quattro passi, tutti saltabili. Serve a partire con un numero sensato e con qualcuno che capisca i pasti.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye, Laptop, Watch } from 'lucide-react';
import { ALLERGENI, ATTIVITA, etaDi, grassoBuono } from '../../nucleo/persona.ts';
import { grassoAOcchio, piano, RITMI, ritmoDa, type Meta } from '../../nucleo/piano.ts';
import { Consiglio, metaDi, Passo } from './piano.tsx';
import { ScegliLingua } from './lingue.tsx';
import { haScelto, SceltaStima } from './scelta.tsx';
import { accendi, accesi, ScegliPromemoria } from './promemoria.tsx';
import { giornoDi } from '../../nucleo/calcoli.ts';
import type { Profilo } from '../../nucleo/tipi.ts';
import { app, useApp } from './stato.ts';
import { nativo, telefono, vibra } from './guscio.ts';
import { soloWeb, vaiA } from './vetrina.ts';
import type { Vai } from './main.tsx';

/** Solo a chi non ha ancora niente: chi ha già pasti o un profilo non la vede mai. */
export const serveInizio = () => {
  const p = app.a.profilo();
  return !p.iniziato && p.energia_kcal == null && !app.a.tutte('pasto').length;
};
const METE: { k: Meta; nome: string }[] = [
  { k: 'giu', nome: 'Dimagrire' },
  { k: 'fermo', nome: 'Restare così' },
  { k: 'su', nome: 'Mettere muscolo' },
];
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

export function Inizio({ apri, fatto }: { apri: Vai['apri']; fatto: () => void }) {
  const a = useApp();
  const [passo, setPasso] = useState(0);
  const [p, setP] = useState<Profilo>({ ritmo_kg: 0, attivita: 1.55 });
  const [anno, setAnno] = useState(''),
    [alt, setAlt] = useState(''),
    [kg, setKg] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [salute, setSalute] = useState<boolean | null>(null);
  const [conSpesa, setConSpesa] = useState<boolean | undefined>(undefined);
  const [grasso, setGrasso] = useState(''),
    [meta, setMeta] = useState('');
  const [mio, setMio] = useState<{ energia?: number; proteine?: number }>({});
  useEffect(() => {
    if (telefono)
      void nativo<{ c_e: boolean }>('salute', { azione: 'stato' })
        .then(x => setSalute(x.c_e))
        .catch(() => setSalute(false));
  }, []);
  // Collegando un altro dispositivo arrivano i suoi dati: non c'è più niente da chiedere.
  useEffect(() => {
    if (!serveInizio()) fatto();
  }, [a.versione()]);
  const intero = useMemo<Profilo>(
    () => ({ ...p, anno_nascita: num(anno), altezza_cm: num(alt), grasso_pct: num(grasso), peso_meta: num(meta) }),
    [p, anno, alt, grasso, meta],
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
  const occhio = grassoAOcchio(intero, peso);
  const grassoStrano = num(grasso) != null && !!peso && !!num(alt) && grassoBuono(intero, peso) == null;
  const chiudi = async () => {
    const e = mio.energia ?? conto?.energia,
      q = mio.proteine ?? conto?.proteine;
    const pulito = Object.fromEntries(
      Object.entries({
        ...intero,
        ritmo_kg: conto?.ritmo ?? 0,
        ...(grassoStrano ? { grasso_pct: undefined } : {}),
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
    await a.preferenze({ spesa: !!conSpesa, ...(a.pref.promemoria ? {} : { promemoria: [] }) });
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
  const campo = (id: string, nome: string, u: string, v: string, set: (t: string) => void, ph: string) => (
    <label>
      {nome}
      <span className="campo">
        <input
          id={`in-${id}`}
          inputMode="decimal"
          value={v}
          placeholder={ph}
          onChange={e => setV(set, e.target.value)}
        />
        <small>{u}</small>
      </span>
    </label>
  );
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
  const passi: { t: string; s: string; c: ReactNode; avanti: string }[] = [
    {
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
      t: 'Per partire da un numero sensato',
      s: 'Serve a proporti quanto mangiare. È tutto facoltativo, e resta qui.',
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
            metti={x => setP({ ...p, sesso: x })}
          />
          <div className="modulo tre">
            {campo('anno', 'Nato nel', '', anno, setAnno, '2000')}
            {campo('alt', 'Altezza', 'cm', alt, setAlt, '170')}
            {campo('kg', 'Peso', 'kg', kg, setKg, '65')}
          </div>
          <div className="modulo una">
            {campo('gr', 'Percentuale di grasso, se la sai', '%', grasso, setGrasso, '–')}
          </div>
          <p className="nota-g">
            {grassoStrano
              ? 'Con questo peso e questa altezza quella percentuale non torna: la ignoro.'
              : occhio
                ? `Facoltativa: rende il conto più preciso. A occhio la tua è fra ${occhio[0]} e ${occhio[1]}%, ma se hai molti muscoli può essere più bassa.`
                : 'Facoltativa: rende il conto più preciso.'}
          </p>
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
          <h2>Quanto ti muovi</h2>
          <Scelte
            nome="Quanto ti muovi"
            l={ATTIVITA.map(x => ({ ...x, k: x.k as number }))}
            v={p.attivita}
            metti={x => setP({ ...p, attivita: x })}
          />
        </>
      ),
    },
    {
      t: 'Che cosa vuoi che succeda',
      s: 'Puoi cambiarlo quando vuoi.',
      avanti: 'Avanti',
      c: (
        <>
          <Scelte
            nome="Che cosa vuoi"
            l={METE}
            v={metaDi(p)}
            metti={m => {
              setMio({});
              const l = RITMI[m];
              // Senza il peso si parte da una persona di 70 kg: appena c'è, si rifà il conto.
              setP({ ...p, ritmo_kg: ritmoDa(peso ?? 70, l[m === 'giu' ? 1 : 0].k) });
            }}
          />
          {conto && (
            <Passo
              p={p}
              peso={peso}
              metti={r => {
                setMio({});
                setP({ ...p, ritmo_kg: r });
              }}
            />
          )}
          {conto && metaDi(p) !== 'fermo' && (
            <div className="modulo una">
              {campo('meta', 'Un peso a cui vorresti arrivare, se ce l’hai', 'kg', meta, setMeta, '–')}
            </div>
          )}
          <Consiglio x={conto} p={intero} peso={peso} {...mio} metti={setMio} />
          <h2>
            Allergie o intolleranze <small>se ne hai</small>
          </h2>
          <div className="pastiglie">
            {ALLERGENI.map(x => {
              const si = !!p.allergie?.includes(x.k);
              return (
                <button
                  type="button"
                  key={x.k}
                  aria-pressed={si}
                  onClick={() => {
                    vibra(5);
                    setP({ ...p, allergie: si ? p.allergie!.filter(y => y !== x.k) : [...(p.allergie ?? []), x.k] });
                  }}>
                  {x.nome}
                </button>
              );
            })}
          </div>
          {!!p.allergie?.length && (
            <p className="nota-g">
              Non te li propone e ti avvisa se compaiono. È un aiuto, non un controllo: per un’allergia vale sempre
              l’etichetta.
            </p>
          )}
        </>
      ),
    },
    {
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
      t: 'Vuoi anche la spesa?',
      s: 'Una pagina in più, solo se ti serve. Si cambia quando vuoi in Impostazioni, Consigli e funzioni.',
      avanti: 'Avanti',
      c: (
        <Scelte
          nome="Vuoi anche la spesa?"
          l={[
            {
              k: true,
              nome: 'Sì, anche la spesa',
              dice: 'Una lista per reparti, con idee da quello che ti manca e quello che hai in casa',
            },
            { k: false, nome: 'No, solo i pasti', dice: 'La pagina Spesa non si vede, e Ciba non ne parla' },
          ]}
          v={conSpesa}
          metti={setConSpesa}
        />
      ),
    },
    {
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
  const scelta = passo === 3;
  const strano =
    passo === 1 &&
    ((num(anno) != null && (eta! < 5 || eta! > 110)) ||
      (num(alt) != null && (num(alt)! < 80 || num(alt)! > 250)) ||
      (num(kg) != null && (num(kg)! < 20 || num(kg)! > 300)));
  return (
    <div className="inizio" key={passo}>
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
          !soloWeb &&
          (link == null ? (
            <button className="link" onClick={() => setLink('')}>
              <Laptop size={17} /> Uso già Ciba su un altro dispositivo
            </button>
          ) : (
            <form
              className="correggi"
              onSubmit={e => {
                e.preventDefault();
                void a.collega(link);
              }}>
              <input
                id="in-link"
                autoFocus
                value={link}
                onChange={e => setLink(e.target.value)}
                placeholder="Incolla il link dell’altro dispositivo"
              />
              <button className="tondo invia" aria-label="Collega" disabled={!link.trim()}>
                <Check size={20} />
              </button>
            </form>
          ))}
        {scelta && !haScelto() && (
          <p className="nota-g">
            Imposta un provider o scegli la chat per cominciare. Si cambia quando vuoi dalle Impostazioni.
          </p>
        )}
        {strano && <p className="esito male">Uno di questi numeri non torna: ricontrollalo.</p>}
      </main>
      <footer>
        {passo > 0 ? (
          <button className="tondo" aria-label="Indietro" onClick={() => setPasso(passo - 1)}>
            <ArrowLeft size={21} />
          </button>
        ) : (
          <button className="link" onClick={() => setPasso(3)}>
            Salta le domande
          </button>
        )}
        <button
          className="principale"
          disabled={strano || (scelta && !haScelto()) || (passo === 4 && conSpesa == null)}
          onClick={() => {
            vibra(8);
            if (ultimo) void chiudi();
            else setPasso(passo + 1);
          }}>
          {x.avanti}
        </button>
      </footer>
    </div>
  );
}
const setV = (f: (t: string) => void, t: string) => f(t.replace(/[^\d.,]/g, '').slice(0, 6));
