import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Braces, ChevronRight, Minus, MoveHorizontal, Plus, Repeat2, Trash2 } from 'lucide-react';
import { giornoDi, momentoDa, nonTorna, somma, sommaPasti, valoreVoce } from '../../nucleo/calcoli.ts';
import { MOMENTI, NUTRIENTI, type Alimento, type Nutriente, type Valori, type Voce } from '../../nucleo/tipi.ts';
import { obiettivo } from '../../nucleo/corpo.ts';
import { ISTRUZIONI } from '../../nucleo/prompt.ts';
import { esporta } from '../../nucleo/formato.ts';
import { rifDi } from '../../nucleo/persona.ts';
import { daTabella } from '../../nucleo/tabella.ts';
import type { Vai } from './main.tsx';
import { app, useApp } from './stato.ts';
import { Barra, Foglio, Foto, kcal, maiusc, n0, n1 } from './pezzi.tsx';
import { copia, vibra } from './guscio.ts';
import { conEstremo, conGrammi, fasciaPasto, haMargine, margineDopo, senzaMargine } from '../../nucleo/margine.ts';
import { FasciaMargine } from './fascia-margine.tsx';
import { SiSegna } from './ripete.tsx';

const COME: Record<Voce['come'], string> = {
  detta: 'detta da te',
  etichetta: 'dall’etichetta',
  foto: 'vista in foto',
  abituale: 'la tua porzione solita',
  stimata: 'stimata',
  corretta: 'corretta da te',
};
const passoDi = (g: number) => (g < 30 ? 1 : g < 200 ? 5 : 10);

/** I tre macro come parti di un intero, in calorie. */
export function Macro({ v }: { v: Valori }) {
  const x = [
    ['Proteine', (v.proteine_g ?? 0) * 4, v.proteine_g, 'm1'],
    ['Carbo', (v.carboidrati_g ?? 0) * 4, v.carboidrati_g, 'm2'],
    ['Grassi', (v.grassi_g ?? 0) * 9, v.grassi_g, 'm3'],
  ] as const;
  const tot = x.reduce((s, y) => s + y[1], 0) || 1;
  return (
    <div className="macro">
      <div className="parti" aria-hidden>
        {x.map(([n, k, , c]) => (
          <i key={n} className={c} style={{ flexGrow: Math.max(k / tot, 0.004) }} />
        ))}
      </div>
      <dl>
        {x.map(([n, , g, c]) => (
          <div key={n}>
            <dt>
              <i className={c} />
              {n}
            </dt>
            <dd>
              {n0(g)}
              <small> g</small>
            </dd>
          </div>
        ))}
        <div>
          <dt>Fibra</dt>
          <dd>
            {n0(v.fibra_g)}
            <small> g</small>
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** Una riga che è anche un cursore: si trascina in orizzontale e i grammi cambiano sotto il dito. */
function RigaVoce({
  v,
  cambia,
  fine,
  togli,
  apriAlimento,
}: {
  v: Voce;
  cambia: (v: Voce) => void;
  fine: () => void;
  togli: () => void;
  apriAlimento: () => void;
}) {
  const [aperta, setAperta] = useState(false);
  const [max, setMax] = useState(() => Math.max(20, (v.max ?? 0) * 1.25, v.grammi * 1.9));
  const da = useRef<{ x: number; g: number; mosso: boolean; l: number; sx: number } | null>(null);
  const [tira, setTira] = useState(false);
  const largo = haMargine(v);
  // Con «Margine» premuto il dito sposta un estremo, e la stima resta dov'è.
  const [estremi, setEstremi] = useState(false);
  const [lato, setLato] = useState<'min' | 'max' | null>(null);
  // Si scala sempre dalla voce com'era quando il dito si è posato: arrotondando a ogni passo il margine si perderebbe per strada.
  const parte = useRef(v);
  const lati = useRef<'min' | 'max' | null>(null);
  const metti = (g: number) => {
    const p = passoDi(g);
    const q = Math.max(0, Math.min(5000, Math.round(g / p) * p));
    if (q !== v.grammi) {
      vibra(4);
      cambia(conGrammi(parte.current, q));
    }
  };
  const sposta = (l: 'min' | 'max', g: number) => {
    const p = passoDi(v.grammi) > 1 ? passoDi(v.grammi) / 5 : 1;
    // Vicino alla linea si aggancia: è lì che il margine finisce.
    const q = Math.abs(g - v.grammi) < max * 0.02 ? v.grammi : Math.max(0, Math.round(g / p) * p);
    const n = conEstremo(v, l, q);
    if (n.min !== v.min || n.max !== v.max) {
      vibra(q === v.grammi ? 12 : 4);
      cambia(n);
    }
  };
  return (
    <div className={`voce ${aperta ? 'aperta' : ''} ${tira ? 'tira' : ''} ${estremi ? 'a-margine' : ''}`}>
      <div
        className="corsa"
        role="slider"
        tabIndex={0}
        aria-label={`Quantità di ${v.nome}`}
        aria-valuemin={0}
        aria-valuemax={Math.round(max)}
        aria-valuenow={Math.round(v.grammi)}
        aria-valuetext={`${n0(v.grammi)} grammi`}
        onPointerDown={e => {
          const b = e.currentTarget.getBoundingClientRect();
          parte.current = v;
          da.current = { x: e.clientX, g: v.grammi, mosso: false, l: b.width, sx: b.left };
        }}
        onPointerMove={e => {
          const d = da.current;
          if (!d) return;
          if (!d.mosso && Math.abs(e.clientX - d.x) > 6) {
            d.mosso = true;
            if (estremi) {
              // Si prende l'estremo dalla parte in cui è il dito; se sono tutti e due sulla linea, quello verso cui si tira.
              const qui = ((e.clientX - d.sx) / d.l) * max;
              const l = largo ? (qui < v.grammi ? 'min' : 'max') : e.clientX < d.x ? 'min' : 'max';
              setLato(l);
              lati.current = l;
              d.g = largo ? v[l]! : v.grammi;
            }
            d.x = e.clientX;
            setTira(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (d.mosso) {
            const g = d.g + ((e.clientX - d.x) / d.l) * max;
            if (estremi && lati.current) sposta(lati.current, g);
            else metti(g);
          }
        }}
        onPointerUp={() => {
          const d = da.current;
          da.current = null;
          if (d?.mosso) {
            setTira(false);
            setLato(null);
            setMax(Math.max(20, v.grammi * 1.9, (v.max ?? 0) * 1.25));
            fine();
          } else if (d) setAperta(!aperta);
        }}
        onPointerCancel={() => {
          if (da.current?.mosso) fine();
          da.current = null;
          setTira(false);
          setLato(null);
        }}
        onKeyDown={e => {
          parte.current = v;
          const s = passoDi(v.grammi) * (e.shiftKey ? 5 : 1);
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            metti(v.grammi + s);
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            metti(v.grammi - s);
          } else if (e.key === 'Enter') setAperta(!aperta);
        }}
        onKeyUp={e => {
          if (e.key.startsWith('Arrow')) fine();
        }}>
        {largo && <span className="forse" style={{ transform: `scaleX(${Math.min(1, v.max! / max)})` }} />}
        <span className="pieno" style={{ transform: `scaleX(${Math.min(1, (largo ? v.min! : v.grammi) / max)})` }} />
        {(largo || estremi) && (
          <span className="linea-q" style={{ left: `${Math.min(100, (v.grammi / max) * 100)}%` }} />
        )}
        {estremi &&
          (['min', 'max'] as const).map(l => (
            <span
              key={l}
              className={`presa-m ${l} ${lato === l ? 'viva' : ''}`}
              style={{ left: `${Math.min(100, ((largo ? v[l]! : v.grammi) / max) * 100)}%` }}
            />
          ))}
        <span className="nome">
          <b>{v.nome}</b>
          <small>
            {estremi
              ? largo
                ? `fra ${n0(v.min)} e ${n0(v.max)} g`
                : 'nessun margine: è certo'
              : `${COME[v.come]}${v.perche && v.come !== 'corretta' ? `: ${v.perche}` : ''}`}
          </small>
        </span>
        <span className="gr">
          <b>{n0(v.grammi)}</b> g<small>{kcal(valoreVoce(v, 'energia_kcal'))} kcal</small>
        </span>
      </div>
      {aperta && (
        <div className="fine">
          <div className="passo">
            <button
              aria-label="Meno"
              onClick={() => {
                parte.current = v;
                metti(v.grammi - passoDi(v.grammi));
                fine();
              }}>
              <Minus size={18} />
            </button>
            <label>
              <input
                inputMode="decimal"
                defaultValue={Math.round(v.grammi)}
                key={v.grammi}
                aria-label="Grammi"
                onFocus={e => e.target.select()}
                onBlur={e => {
                  const g = Number(e.target.value.replace(',', '.'));
                  if (g >= 0 && g !== v.grammi && Number.isFinite(g)) {
                    cambia(conGrammi(v, g));
                    fine();
                  }
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />{' '}
              g
            </label>
            <button
              aria-label="Più"
              onClick={() => {
                parte.current = v;
                metti(v.grammi + passoDi(v.grammi));
                fine();
              }}>
              <Plus size={18} />
            </button>
          </div>
          <button
            type="button"
            className="tasto-m"
            aria-pressed={estremi}
            onClick={() => {
              vibra(8);
              setEstremi(!estremi);
            }}>
            <MoveHorizontal size={17} />
            Margine
          </button>
          {estremi && (
            <p className="nota-g">
              Trascina i due estremi sulla barra: la stima resta ferma. Portandoli tutti e due sulla linea il margine
              sparisce.{' '}
              {largo && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    cambia(senzaMargine(v));
                    fine();
                  }}>
                  Toglilo subito
                </button>
              )}
            </p>
          )}
          <button className="link" onClick={apriAlimento}>
            Valori per 100 g
          </button>
          <button className="link" onClick={togli}>
            Togli
          </button>
        </div>
      )}
    </div>
  );
}

export function Nutrienti({
  voci,
  rif,
  giorni = 1,
  energia,
}: {
  voci: Voce[];
  rif?: boolean;
  giorni?: number;
  energia?: number | null;
}) {
  const s = somma(voci);
  const p = app.a.profilo() as Record<string, number | undefined>;
  return (
    <div className="nutrienti">
      {NUTRIENTI.map(n => {
        const v = s.valori[n.k];
        const r = rif ? (n.k === 'energia_kcal' && energia) || (rifDi(n.k, app.a.profilo()) ?? p[n.k] ?? null) : null;
        if ((n.k === 'alcol_g' || n.k === 'caffeina_mg') && !v) return null;
        return (
          <div key={n.k}>
            <span>{n.nome}</span>
            {r ? <Barra v={(v ?? 0) / giorni} max={r} /> : <span />}
            <b>
              {n1(v == null ? null : v / giorni)}{' '}
              <small>
                {n.u}
                {r ? ` di ${n0(r)}` : ''}
              </small>
            </b>
            {s.parziali.has(n.k) && v != null && (
              <em title="Per qualche alimento questo valore non è noto">parziale</em>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function FoglioPasto({
  id,
  chiudi,
  apriAlimento,
}: {
  id: string;
  chiudi: () => void;
  apriAlimento: (id: string) => void;
}) {
  const a = useApp();
  const r = a.a.prendi('pasto', id);
  const [voci, setVoci] = useState(r?.d.voci ?? []);
  const [t, setT] = useState('');
  const ult = useRef(voci);
  ult.current = voci;
  const versione = r?.agg;
  useEffect(() => {
    if (r) setVoci(r.d.voci);
  }, [versione]);
  useEffect(() => {
    if (!r) chiudi();
  }, [!r]);
  if (!r) return null;
  const p = r.d;
  const s = somma(voci).valori;
  const largo = fasciaPasto({ voci, margine: voci === p.voci ? p.margine : margineDopo(p.margine, p.voci, voci) });
  const inv = a.invii.find(i => i.pastoId === id);
  const av = a.a.prendi('avanzo', id)?.d.porzioni ?? 0;
  // «fine» arriva nello stesso gesto dell'ultimo cambiamento: si tiene aggiornato subito, senza aspettare il disegno.
  const cambia = (i: number, v: Voce) => {
    ult.current = ult.current.map((x, j) => (j === i ? v : x));
    setVoci(ult.current);
  };
  const salva = (v = ult.current) => void app.pasto(id, { voci: v, margine: margineDopo(p.margine, p.voci, v) });
  const oggi = giornoDi(new Date());
  return (
    <Foglio titolo={p.titolo} chiudi={chiudi} alto>
      {p.foto && (
        <div className="foto">
          {p.foto.map(f => (
            <Foto key={f} id={f} />
          ))}
        </div>
      )}
      <div className="capo">
        <span className="kc">
          <b>{kcal(s.energia_kcal)}</b> kcal
        </span>
        <div className="quando">
          <input
            type="date"
            aria-label="Giorno"
            value={p.giorno}
            max={oggi}
            onChange={e => e.target.value && void app.pasto(id, { giorno: e.target.value })}
          />
          <input
            type="time"
            aria-label="Ora"
            value={p.ora}
            onChange={e =>
              e.target.value && void app.pasto(id, { ora: e.target.value, momento: momentoDa(e.target.value) })
            }
          />
          <select
            aria-label="Momento"
            value={p.momento}
            onChange={e => void app.pasto(id, { momento: e.target.value as typeof p.momento })}>
            {MOMENTI.map(m => (
              <option key={m} value={m}>
                {maiusc(m)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {largo && <FasciaMargine f={largo} />}
      <Macro v={s} />
      {p.domanda && !inv && a.conModello() && (
        <div className="domanda larga">
          <span>{p.domanda.testo}</span>
          {p.domanda.opzioni.map(o => (
            <button key={o} onClick={() => void app.manda(`${p.domanda!.testo} ${o}`, [], p.giorno, id)}>
              {o}
            </button>
          ))}
        </div>
      )}
      <div className="voci">
        {voci.map((v, i) => (
          <RigaVoce
            key={`${v.alimento}-${i}`}
            v={v}
            cambia={x => cambia(i, x)}
            fine={() => salva()}
            togli={() => {
              const x = voci.filter((_, j) => j !== i);
              if (x.length) {
                setVoci(x);
                salva(x);
              } else void app.togli('pasto', id, p.titolo);
            }}
            apriAlimento={() => apriAlimento(v.alimento)}
          />
        ))}
      </div>
      {a.conModello() && (
        <form
          className="correggi"
          onSubmit={e => {
            e.preventDefault();
            if (!t.trim()) return;
            void app.manda(t, [], p.giorno, id);
            setT('');
          }}>
          <input
            id="correggi"
            value={t}
            onChange={e => setT(e.target.value)}
            placeholder="Correggi a parole: «era metà», «c’era anche il pane»"
            aria-label="Correggi a parole"
          />
          <button className="tondo invia" aria-label="Correggi" disabled={!t.trim()}>
            <ArrowUp size={20} strokeWidth={2.6} />
          </button>
        </form>
      )}
      {inv && (
        <p className="stato correzione">
          {inv.stato === 'capisco' ? (
            <>
              <i className="onda" />
              {inv.mostra ?? 'Correggo'}
            </>
          ) : (
            (inv.errore ?? 'In coda')
          )}
          {inv.stato !== 'capisco' && (
            <button className="link" onClick={() => void app.riprova(inv.id)}>
              Riprova
            </button>
          )}
        </p>
      )}
      <div className="dopo">
        <div className="ritmo">
          <span>
            <b>Ne è avanzato</b>
            <small>{av ? 'Lo trovi pronto in Oggi per quattro giorni' : 'Porzioni come questa, già cucinate'}</small>
          </span>
          <div className="passo">
            <button aria-label="Una porzione in meno" disabled={!av} onClick={() => void app.avanza(id, av - 1)}>
              <Minus size={18} />
            </button>
            <b>{av}</b>
            <button aria-label="Una porzione in più" onClick={() => void app.avanza(id, av + 1)}>
              <Plus size={18} />
            </button>
          </div>
        </div>
        <SiSegna t="pasto" id={id} />
      </div>
      <details className="altro">
        <summary>Tutti i nutrienti</summary>
        <Nutrienti voci={voci} rif />
      </details>
      {(p.testo || p.fonte.nome || p.fonte.tipo === 'luna') && (
        <p className="detto-da">
          {p.testo ? `Hai scritto: «${p.testo}». ` : ''}
          {p.fonte.nome || p.fonte.tipo === 'luna'
            ? `Capito da ${p.fonte.nome ?? 'Luna'}${p.fonte.modello ? `, ${p.fonte.modello}` : ''}.`
            : ''}
        </p>
      )}
      <div className="fondo">
        <button
          onClick={() => {
            void app.ripeti({ ...p, voci }, oggi);
            chiudi();
          }}>
          <Repeat2 size={18} />
          Di nuovo oggi
        </button>
        <button
          onClick={() =>
            void copia(JSON.stringify({ ciba: 2, istruzioni: ISTRUZIONI, pasti: [esporta(p, voci)] }, null, 1)).then(
              () => app.di('JSON copiato'),
            )
          }>
          <Braces size={18} />
          Copia JSON
        </button>
        <button
          onClick={() => {
            void app.togli('pasto', id, p.titolo);
          }}>
          <Trash2 size={18} />
          Elimina
        </button>
      </div>
    </Foglio>
  );
}

export function FoglioNutrienti({ giorno, chiudi, apri }: { giorno: string; chiudi: () => void; apri: Vai['apri'] }) {
  const a = useApp();
  const ob = obiettivo(a.a, giorno);
  const ps = a.a.pastiDel(giorno);
  return (
    <Foglio titolo="Tutti i nutrienti" chiudi={chiudi} alto>
      {ob.energia != null && (
        <button className="copia-riga vai-corpo" onClick={() => apri({ tipo: 'corpo', giorno })}>
          <span>
            <b>Obiettivo {n0(ob.energia)} kcal</b>
            <small>
              {ob.extra
                ? `${n0(ob.base)} di base e ${n0(ob.extra)} perché ti sei mosso di più`
                : 'Come si calcola, e quanto contano movimento, sonno e peso'}
            </small>
          </span>
          <ChevronRight size={18} />
        </button>
      )}
      <Macro v={sommaPasti(ps.map(p => p.d)).valori} />
      <Nutrienti voci={ps.flatMap(p => p.d.voci)} rif energia={ob.energia} />
      <p className="detto-da">
        I riferimenti sono i LARN per un adulto, i tuoi obiettivi per energia e proteine. Il sodio è una quota adeguata,
        non un traguardo.
      </p>
    </Foglio>
  );
}

const FONTE: Record<Alimento['fonte'], string> = {
  etichetta: 'Letti dall’etichetta',
  stima: 'Stimati dal modello',
  corretta: 'Corretti da te',
  json: 'Arrivati da un JSON esterno',
  catalogo: 'Dal catalogo CIQUAL 2020',
};
export function FoglioAlimento({ id, chiudi }: { id: string; chiudi: () => void }) {
  const a = useApp();
  const r = a.a.prendi('alimento', id);
  const [nome, setNome] = useState(r?.d.nome ?? '');
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      NUTRIENTI.map(n => [
        n.k,
        r?.d.per100[n.k] == null ? '' : String(Math.round(r.d.per100[n.k]! * 100) / 100).replace('.', ','),
      ]),
    ),
  );
  const tb = r?.d.tabella;
  const [ufficiale, setUfficiale] = useState<Valori | null>(null);
  useEffect(() => {
    if (tb?.esito === 'diversa') void a.tabella().then(t => setUfficiale(daTabella(t, tb.codice)?.per100 ?? null));
  }, [tb?.codice]);
  if (!r) return null;
  const [stimati, setStimati] = useState<Nutriente[]>(r?.d.stimati ?? []);
  const [aspetta, setAspetta] = useState(false);
  const vuoti = NUTRIENTI.filter(n => !v[n.k].trim() && n.k !== 'alcol_g');
  const stima = async () => {
    setAspetta(true);
    try {
      const per: Valori = {};
      for (const n of NUTRIENTI) if (v[n.k].trim()) per[n.k as Nutriente] = Number(v[n.k].replace(',', '.'));
      const x = await app.stimaMancanti(nome, per);
      const k = Object.keys(x) as Nutriente[];
      setV(q => ({ ...q, ...Object.fromEntries(k.map(y => [y, String(x[y]).replace('.', ',')])) }));
      setStimati(q => [...new Set([...q, ...k])]);
      app.di(k.length ? `${k.length} valori stimati: guardali e salva` : 'Non è riuscito a stimarli');
    } catch (e) {
      app.di((e as Error).message, undefined, 'errore');
    }
    setAspetta(false);
  };
  const salva = async () => {
    const per100: Valori = {};
    for (const n of NUTRIENTI) {
      const x = Number(v[n.k].replace(',', '.'));
      if (v[n.k].trim() && Number.isFinite(x) && x >= 0) per100[n.k as Nutriente] = x;
    }
    // Riempire i buchi non è correggere: quello che c'era resta quello dell'etichetta.
    const soloStime = NUTRIENTI.every(
      n =>
        stimati.includes(n.k) ||
        (r.d.per100[n.k] == null ? per100[n.k] == null : Math.abs((per100[n.k] ?? -1) - r.d.per100[n.k]!) < 0.006),
    );
    const d: Alimento = {
      ...(r.d.bevanda ? { bevanda: true } : {}),
      ...(r.d.codice ? { codice: r.d.codice } : {}),
      ...(r.d.allergeni ? { allergeni: r.d.allergeni } : {}),
      ...(stimati.length ? { stimati } : {}),
      nome: nome.trim() || r.d.nome,
      per100,
      fonte: soloStime ? r.d.fonte : 'corretta',
    };
    if (nonTorna(per100) && !soloStime) app.di('Le calorie non tornano con i macro: salvo lo stesso');
    await app.metti('alimento', id, d);
    for (const p of a.a.tutte('pasto'))
      if (p.d.voci.some(x => x.alimento === id))
        await app.pasto(p.id, { voci: p.d.voci.map(x => (x.alimento === id ? { ...x, nome: d.nome, per100 } : x)) });
    app.di('Aggiornato, anche nei pasti già registrati');
    chiudi();
  };
  return (
    <Foglio titolo={r.d.nome} chiudi={chiudi} alto>
      <p className="detto-da">
        {FONTE[r.d.fonte]}
        {r.d.dubbio ? '. Le calorie non tornano del tutto con i macro: se hai l’etichetta, correggili.' : '.'}
        {tb?.esito === 'usata'
          ? ` È «${tb.nome}».`
          : tb?.esito === 'vicina'
            ? ` La tabella CIQUAL li conferma: «${tb.nome}».`
            : ''}
      </p>
      {ufficiale && tb && (
        <div className="ufficiale">
          <span>
            <b>
              La tabella CIQUAL dice {n0(ufficiale.energia_kcal)} kcal e {n1(ufficiale.proteine_g)} g di proteine
            </b>
            <small>per «{tb.nome}». Se è lo stesso alimento, usala.</small>
          </span>
          <button
            className="secondario"
            onClick={() => {
              setV(
                Object.fromEntries(
                  NUTRIENTI.map(n => [
                    n.k,
                    (ufficiale[n.k] ?? r.d.per100[n.k]) == null
                      ? ''
                      : String(Math.round((ufficiale[n.k] ?? r.d.per100[n.k])! * 100) / 100).replace('.', ','),
                  ]),
                ),
              );
              setUfficiale(null);
            }}>
            Usa questi
          </button>
        </div>
      )}
      <form
        className="valori"
        onSubmit={e => {
          e.preventDefault();
          void salva();
        }}>
        <label className="tutto">
          Nome
          <input id="al-nome" value={nome} onChange={e => setNome(e.target.value)} />
        </label>
        <p>Per 100 g</p>
        {vuoti.length > 0 && a.puoChiedere() && (
          <button type="button" className="secondario tutto" disabled={aspetta} onClick={() => void stima()}>
            {aspetta
              ? 'Ci penso'
              : vuoti.length === 1
                ? 'Stima quello che manca'
                : `Stima i ${vuoti.length} che mancano`}
          </button>
        )}
        {NUTRIENTI.map(n => (
          <label key={n.k}>
            <span>
              {n.nome}
              {stimati.includes(n.k) && <small> stimato</small>}
            </span>
            <span className="campo">
              <input
                id={`al-${n.k}`}
                inputMode="decimal"
                value={v[n.k]}
                placeholder="?"
                onChange={e => {
                  setV({ ...v, [n.k]: e.target.value });
                  setStimati(q => q.filter(y => y !== n.k));
                }}
              />
              <small>{n.u}</small>
            </span>
          </label>
        ))}
        <button className="principale">Salva</button>
      </form>
    </Foglio>
  );
}
