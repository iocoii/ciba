import { tn } from '../../nucleo/lingua.ts';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Braces, ChevronRight, Minus, Plus, Repeat2, Trash2 } from 'lucide-react';
import { giornoDi, momentoDa, nonTorna, somma, sommaPasti, valoreVoce } from '../../nucleo/calcoli.ts';
import {
  MOMENTI,
  NUTRIENTI,
  type Alimento,
  type Nutriente,
  type Pasto,
  type Valori,
  type Voce,
} from '../../nucleo/tipi.ts';
import { obiettivo } from '../../nucleo/corpo.ts';
import { ISTRUZIONI } from '../../nucleo/prompt.ts';
import { esporta } from '../../nucleo/formato.ts';
import { rifDi } from '../../nucleo/persona.ts';
import { macroDi } from '../../nucleo/piano.ts';
import { daTabella } from '../../nucleo/tabella.ts';
import type { Vai } from './main.tsx';
import { app, useApp } from './stato.ts';
import { Barra, Foglio, Foto, kcal, maiusc, n0, n1, quanto } from './pezzi.tsx';
import { copia, vibra } from './guscio.ts';
import {
  conEstremo,
  conGrammi,
  fasciaGiorno,
  fasciaPasto,
  haMargine,
  margineDopo,
  marginiCon,
  marginiDopo,
  pastoConEstremo,
  senzaMargine,
} from '../../nucleo/margine.ts';
import { FasciaMargine, fra } from './fascia-margine.tsx';
import { useTreMani, type Mano } from './tre-mani.ts';
import { SiSegna } from './ripete.tsx';
import { SchedaInvio } from './oggi.tsx';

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
export function Macro({ v, pasti }: { v: Valori; pasti: Pick<Pasto, 'voci' | 'margine' | 'margini'>[] }) {
  const largo = (k: Nutriente) => {
    const f = fasciaGiorno(pasti, k);
    return f && n0(f.min) !== n0(f.max) ? <small className="fra">{fra(f, f.val)}</small> : null;
  };
  const x = [
    ['Proteine', (v.proteine_g ?? 0) * 4, v.proteine_g, 'm1', 'proteine_g'],
    ['Carbo', (v.carboidrati_g ?? 0) * 4, v.carboidrati_g, 'm2', 'carboidrati_g'],
    ['Grassi', (v.grassi_g ?? 0) * 9, v.grassi_g, 'm3', 'grassi_g'],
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
        {x.map(([n, , g, c, k]) => (
          <div key={n}>
            <dt>
              <i className={c} />
              {n}
            </dt>
            <dd>
              {n0(g)}
              <small> g</small>
              {largo(k)}
            </dd>
          </div>
        ))}
        <div>
          <dt>Fibra</dt>
          <dd>
            {n0(v.fibra_g)}
            <small> g</small>
            {largo('fibra_g')}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** Una riga che è anche una barra: dalla linea si cambia la quantità, dagli estremi il margine. */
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
  const spazio = () => Math.max(20, v.grammi * 1.9, (v.max ?? 0) * 1.25);
  const [max, setMax] = useState(spazio);
  const largo = haMargine(v);
  // Si scala sempre dalla voce com'era quando il dito si è posato: arrotondando a ogni passo il margine si perderebbe per strada.
  const parte = useRef(v);
  const metti = (g: number) => {
    const p = passoDi(g);
    const q = Math.max(0, Math.min(5000, Math.round(g / p) * p));
    if (q !== v.grammi) {
      vibra(4);
      cambia(conGrammi(parte.current, q));
    }
  };
  const sposta = (l: 'min' | 'max', g: number) => {
    // Vicino alla linea si aggancia: è lì che il margine finisce.
    const q = Math.abs(g - v.grammi) < max * 0.02 ? v.grammi : Math.max(0, Math.round(g));
    const n = conEstremo(parte.current, l, q);
    if (n.min !== v.min || n.max !== v.max) {
      vibra(q === v.grammi ? 12 : 3);
      cambia(n);
    }
  };
  const t = useTreMani({
    p: { min: largo ? v.min! : v.grammi, val: v.grammi, max: largo ? v.max! : v.grammi },
    scala: max,
    inizia: () => {
      parte.current = v;
    },
    muovi: (m, g) => (m === 'val' ? metti(g) : sposta(m, g)),
    fine: () => {
      setMax(spazio());
      fine();
    },
    tocco: () => setAperta(!aperta),
  });
  const di = (g: number) => `${Math.min(100, (g / max) * 100)}%`;
  const passo = (d: number) => {
    parte.current = v;
    metti(v.grammi + d * passoDi(v.grammi));
    fine();
  };
  return (
    <div className={`voce ${aperta ? 'aperta' : ''} ${t.mano === 'val' ? 'tira' : ''} ${t.mano ? 'in-mano' : ''}`}>
      <div
        className="corsa"
        role="slider"
        tabIndex={0}
        aria-label={`Quantità di ${v.nome}`}
        aria-valuemin={0}
        aria-valuemax={Math.round(max)}
        aria-valuenow={Math.round(v.grammi)}
        aria-valuetext={`${n0(v.grammi)} grammi${largo ? `, fra ${n0(v.min)} e ${n0(v.max)}` : ''}`}
        {...t.gesti}
        onKeyDown={e => {
          if (e.key === 'Enter') setAperta(!aperta);
          else t.frecce(passoDi(v.grammi))(e);
        }}>
        {largo && <span className="forse" style={{ transform: `scaleX(${Math.min(1, v.max! / max)})` }} />}
        <span className="pieno" style={{ transform: `scaleX(${Math.min(1, (largo ? v.min! : v.grammi) / max)})` }} />
        {largo && (
          <>
            <span className={`mano ${t.mano === 'min' ? 'viva' : ''}`} style={{ left: di(v.min!) }} />
            <span className={`mano ${t.mano === 'max' ? 'viva' : ''}`} style={{ left: di(v.max!) }} />
          </>
        )}
        <span className={`linea-q ${t.mano === 'val' ? 'viva' : ''}`} style={{ left: di(v.grammi) }} />
        <span className="nome">
          <b>{v.nome}</b>
          <small>
            {t.mano === 'min' || t.mano === 'max'
              ? largo
                ? `fra ${n0(v.min)} e ${n0(v.max)} g`
                : 'nessun margine'
              : `${COME[v.come]}${v.perche && v.come !== 'corretta' ? `: ${v.perche}` : ''}`}
          </small>
        </span>
        <span className="gr">
          {t.mano === 'min' || t.mano === 'max' ? (
            <>
              <b>{n0(largo ? v[t.mano] : v.grammi)}</b> g<small>{t.mano === 'min' ? 'al minimo' : 'al massimo'}</small>
            </>
          ) : (
            <>
              <b>{n0(v.grammi)}</b> g<small>{kcal(valoreVoce(v, 'energia_kcal'))} kcal</small>
            </>
          )}
        </span>
      </div>
      {aperta && (
        <div className="fine">
          <div className="passo">
            <button aria-label="Meno" onClick={() => passo(-1)}>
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
            <button aria-label="Più" onClick={() => passo(1)}>
              <Plus size={18} />
            </button>
          </div>
          <button
            className="link"
            onClick={() => {
              vibra(8);
              // Un margine nuovo parte largo un quinto per parte: è solo un posto da cui tirare i due estremi.
              const n = largo
                ? senzaMargine(v)
                : { ...v, min: Math.round(v.grammi * 0.8), max: Math.max(v.grammi + 1, Math.round(v.grammi * 1.2)) };
              cambia(n);
              setMax(Math.max(20, v.grammi * 1.9, (n.max ?? 0) * 1.25));
              fine();
            }}>
            {largo ? 'Togli il margine' : 'Metti un margine'}
          </button>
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
  pasti,
  rif,
  giorni = 1,
  energia,
}: {
  voci: Voce[];
  /** per dire fra quanto e quanto */ pasti: Pick<Pasto, 'voci' | 'margine' | 'margini'>[];
  rif?: boolean;
  giorni?: number;
  energia?: number | null;
}) {
  const s = somma(voci);
  const chi = app.a.profilo();
  const m = macroDi(chi, energia);
  const suo: Valori = {
    energia_kcal: energia ?? undefined,
    proteine_g: chi.proteine_g,
    carboidrati_g: m.carboidrati,
    grassi_g: m.grassi,
    fibra_g: m.fibra,
  };
  return (
    <div className="nutrienti">
      {NUTRIENTI.map(n => {
        const v = s.valori[n.k];
        const r = rif ? (suo[n.k] ?? rifDi(n.k, chi)) : null;
        const f = v == null ? null : fasciaGiorno(pasti, n.k);
        if ((n.k === 'alcol_g' || n.k === 'caffeina_mg') && !v) return null;
        return (
          <div key={n.k}>
            <span>{n.nome}</span>
            {r ? (
              <Barra v={(v ?? 0) / giorni} max={r} f={f && { min: f.min / giorni, max: f.max / giorni }} />
            ) : (
              <span />
            )}
            <b>
              {quanto(n.k, v == null ? null : v / giorni)}{' '}
              <small>
                {n.u}
                {r ? ` di ${n0(r)}` : ''}
              </small>
            </b>
            {(f || (s.parziali.has(n.k) && v != null)) && (
              <em>
                {f && `fra ${quanto(n.k, f.min / giorni)} e ${quanto(n.k, f.max / giorni)}`}
                {f && s.parziali.has(n.k) ? ', ' : ''}
                {s.parziali.has(n.k) && 'parziale'}
              </em>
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
  apri,
}: {
  id: string;
  chiudi: () => void;
  apri: Vai['apri'];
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
  // Tutti gli stati stanno prima dell'uscita: un pasto eliminato fa sparire la riga mentre il foglio è ancora aperto.
  const inizio = useRef<{ voci: Voce[]; margine: Pasto['margine'] }>({ voci, margine: r?.d.margine });
  const [margineVivo, setMargineVivo] = useState<Pasto['margine']>();
  if (!r) return null;
  const p = r.d;
  const s = somma(voci).valori;
  const inv = a.invii.find(i => i.pastoId === id);
  const av = a.a.prendi('avanzo', id)?.d.porzioni ?? 0;
  // «fine» arriva nello stesso gesto dell'ultimo cambiamento: si tiene aggiornato subito, senza aspettare il disegno.
  const cambia = (i: number, v: Voce) => {
    ult.current = ult.current.map((x, j) => (j === i ? v : x));
    setVoci(ult.current);
  };
  const salva = (v = ult.current) =>
    void app.pasto(id, {
      voci: v,
      margine: margineDopo(p.margine, p.voci, v),
      margini: marginiDopo(p.margini, p.voci, v),
    });
  // La barra grande: la linea allarga o stringe tutto il piatto, gli estremi cambiano solo il margine del pasto.
  const primaDi = fasciaPasto(p);
  const ora = {
    voci,
    margine: margineVivo ?? (voci === p.voci ? p.margine : margineDopo(p.margine, p.voci, voci)),
    margini:
      margineVivo && primaDi ? marginiCon(p.margini, voci, primaDi, margineVivo) : marginiDopo(p.margini, p.voci, voci),
  };
  const largo = fasciaPasto(ora);
  const muoviPasto = (m: Mano, k: number) => {
    const da = inizio.current;
    const v0 = somma(da.voci).valori.energia_kcal ?? 0;
    if (m === 'val') {
      if (v0 <= 0) return;
      const q = Math.max(0.05, Math.min(5, k / v0));
      ult.current = da.voci.map(v => conGrammi(v, Math.max(1, Math.round(v.grammi * q))));
      setVoci(ult.current);
    } else {
      const f = fasciaPasto({ voci: da.voci, margine: da.margine });
      if (!f) return;
      const vicino = Math.abs(k - f.val) < f.max * 0.02;
      setMargineVivo(pastoConEstremo(f, m, vicino ? f.val : Math.round(k / 10) * 10));
    }
  };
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
                {maiusc(tn(m))}
              </option>
            ))}
          </select>
        </div>
      </div>
      {(largo || margineVivo) && (
        <FasciaMargine
          f={largo ?? { min: s.energia_kcal!, val: s.energia_kcal!, max: s.energia_kcal! }}
          inizia={() => {
            inizio.current = { voci, margine: p.margine };
          }}
          muovi={muoviPasto}
          fine={m => {
            if (m === 'val') salva();
            else if (margineVivo) void app.pasto(id, { margine: margineVivo, margini: ora.margini });
            setMargineVivo(undefined);
          }}
        />
      )}
      <Macro v={s} pasti={[ora]} />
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
      {/* Portata in una chat, o ferma con un errore: servono gli stessi tasti di Oggi, «Incolla» compreso. */}
      {inv && (inv.stato === 'altrove' || (inv.stato !== 'capisco' && inv.errore)) && (
        <SchedaInvio i={inv} apri={apri} />
      )}
      {inv && (inv.stato === 'capisco' || (inv.stato !== 'altrove' && !inv.errore)) && (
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
        <Nutrienti voci={voci} pasti={[ora]} rif />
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
      <Macro v={sommaPasti(ps.map(p => p.d)).valori} pasti={ps.map(p => p.d)} />
      <Nutrienti voci={ps.flatMap(p => p.d.voci)} pasti={ps.map(p => p.d)} rif energia={ob.energia} />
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
  const [stimati, setStimati] = useState<Nutriente[]>(r?.d.stimati ?? []);
  const [aspetta, setAspetta] = useState(false);
  useEffect(() => {
    if (!r) chiudi();
  }, [!r]);
  if (!r) return null;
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
      if (p.d.voci.some(x => x.alimento === id)) {
        const voci = p.d.voci.map(x => (x.alimento === id ? { ...x, nome: d.nome, per100 } : x));
        await app.pasto(p.id, {
          voci,
          margine: margineDopo(p.d.margine, p.d.voci, voci),
          margini: marginiDopo(p.d.margini, p.d.voci, voci),
        });
      }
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
