// Il corpo che cambia il cibo: da dove viene l'obiettivo di oggi, la notte, la caffeina, il peso.
import { useState } from 'react';
import { Activity, Check, ChevronRight, Footprints, Minus, Moon, Plus, Scale, Watch } from 'lucide-react';
import { dataDi, giornoDi, spostaGiorno, ultimoPeso } from '../../nucleo/calcoli.ts';
import { daRicontrollare, nonScende, ritmoSano } from '../../nucleo/persona.ts';
import { bandDi, leggiFasi, quantoFa } from '../../nucleo/band.ts';
import { daDire } from '../../nucleo/riguardo.ts';
import { hm, inOre, quadro, SOGLIA_LETTO, type Quadro, saltoPeso } from '../../nucleo/corpo.ts';
import { FasciaConsumo, GraficoPeso, Meta } from './peso.tsx';
import { useApp } from './stato.ts';
import { Barra, dataMedia, Foglio, kcal, n0 } from './pezzi.tsx';
import { vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

const virgola = (x: number, c = 1) => x.toFixed(c).replace('.', ',');
/** Una riga sola, e solo quando il corpo ha qualcosa da dire sul cibo di quel giorno. */
export function RigaCorpo({ giorno, apri }: { giorno: string; apri: Vai['apri'] }) {
  const a = useApp();
  const q = quadro(a.a, giorno);
  const o = q.obiettivo;
  const dice = [
    o.extra > 0 && {
      I: o.movimento.da === 'allenamento' ? Activity : Footprints,
      t: `+${n0(o.extra)} kcal`,
      s: o.movimento.da === 'allenamento' ? 'per l’allenamento' : 'ti sei mosso più del solito',
    },
    q.notte?.corta && { I: Moon, t: `Notte corta, ${inOre(q.notte.min)}`, s: 'più fame è normale' },
  ].filter(x => !!x);
  if (!dice.length) return null;
  return (
    <button className="riga-corpo" onClick={() => apri({ tipo: 'corpo', giorno })}>
      {dice.map(({ I, t, s }) => (
        <span key={t} className={I === Moon ? 'luna' : ''}>
          <I size={18} />
          <b>{t}</b>
          <small>{s}</small>
        </span>
      ))}
      <ChevronRight size={18} className="freccia" />
    </button>
  );
}

/** Il giorno è tutto qui? Le medie contano solo i giorni completi. */
export function GiornoCompleto({
  giorno,
  si,
  detto,
  apri,
}: {
  giorno: string;
  si: boolean;
  detto: boolean;
  apri: Vai['apri'];
}) {
  const a = useApp();
  const oggi = giorno === giornoDi(new Date());
  if (oggi && !si && new Date().getHours() < 17) return null;
  return (
    <button
      className={`completo ${si ? 'si' : ''}`}
      aria-pressed={si}
      onClick={() => {
        vibra(8);
        // Chiuso il giorno, se è uno di troppi così lo si dice subito.
        void a.completo(giorno, !si).then(() => {
          if (!si && daDire(a.a)) apri({ tipo: 'riguardo' });
        });
      }}>
      <i>{si && <Check size={15} strokeWidth={3} />}</i>
      <span>{si ? 'Giorno completo' : 'Manca qualcosa'}</span>
      <small>{si ? (detto ? 'conta nelle medie' : 'ci sono pranzo e cena') : 'tocca se è tutto qui'}</small>
    </button>
  );
}

export function Pesata({ fatto }: { fatto?: () => void }) {
  const a = useApp();
  const oggi = giornoDi(new Date());
  const pesi = a.a
    .tutte('peso')
    .map(x => x.d)
    .sort((x, y) => x.giorno.localeCompare(y.giorno));
  const u = pesi.at(-1);
  const [t, setT] = useState(u ? virgola(u.kg) : '');
  const v = Number(t.replace(',', '.'));
  const ok = v > 20 && v < 300;
  const [sicuro, setSicuro] = useState<number | null>(null);
  const raro = (kg?: number) => {
    const x = daRicontrollare(a.a.profilo(), kg);
    return x === 'altezza' ? null : x;
  };
  const chiede = ok && sicuro === v;
  const sposta = (d: number) => {
    vibra(4);
    setT(virgola((ok ? v : 60) + d));
  };
  return (
    <form
      className="pesata"
      onSubmit={e => {
        e.preventDefault();
        if (!ok) return;
        // Un numero improbabile di solito è un tasto sbagliato: si chiede una volta sola.
        const prima = u && u.giorno !== oggi && u.giorno > spostaGiorno(oggi, -30) ? u.kg : null;
        if (sicuro !== v && ((raro(v) && raro(v) !== raro(u?.kg)) || (prima && Math.abs(v - prima) > prima * 0.1))) {
          vibra(20);
          return setSicuro(v);
        }
        vibra(12);
        void a.metti('peso', oggi, { giorno: oggi, kg: Math.round(v * 10) / 10 }).then(() => {
          a.di(saltoPeso(a.a, oggi, v) ?? `Peso ${virgola(v)} kg`);
          fatto?.();
        });
      }}>
      <div className="passo grande">
        <button type="button" aria-label="Meno un etto" disabled={!ok} onClick={() => sposta(-0.1)}>
          <Minus size={22} />
        </button>
        <label>
          <input
            id="peso-kg"
            inputMode="decimal"
            value={t}
            placeholder="–"
            aria-label="Peso in chili"
            onFocus={e => e.target.select()}
            onChange={e => setT(e.target.value)}
          />{' '}
          kg
        </label>
        <button type="button" aria-label="Più un etto" disabled={!ok} onClick={() => sposta(0.1)}>
          <Plus size={22} />
        </button>
      </div>
      <button className="principale" disabled={!ok}>
        {chiede ? 'Sì, è giusto' : u?.giorno === oggi ? 'Correggi' : 'Segna'}
      </button>
      {chiede && (
        <p className="nota-g">{`${virgola(v)} kg è molto lontano da quello che mi aspettavo. Hai scritto bene?`}</p>
      )}
      {u && u.giorno !== oggi && (
        <small>
          L’ultima volta {virgola(u.kg)} kg, {quantoFa(u.giorno)}
        </small>
      )}
    </form>
  );
}
export function FoglioPeso({ chiudi }: { chiudi: () => void }) {
  const a = useApp();
  const piu = a.a.tutte('peso').length > 1;
  return (
    <Foglio titolo="Il tuo peso" chiudi={chiudi} alto={piu}>
      <Pesata fatto={piu ? undefined : chiudi} />
      {piu && <GraficoPeso />}
      <div className="sotto-peso">
        <Meta />
      </div>
      <p className="nota-g">
        Basta una volta a settimana, al mattino. Con tre pesate in almeno due settimane e dieci giorni completi,
        l’obiettivo si ricava da quello che consumi davvero.
      </p>
    </Foglio>
  );
}

const Confronta = ({
  nome,
  v,
  solito,
  f,
  tinta,
  dice = 'di solito',
}: {
  nome: string;
  v: number;
  solito?: number;
  f: (x: number) => string;
  tinta: string;
  dice?: string;
}) => {
  const max = Math.max(v, solito ?? 0) || 1;
  return (
    <div className={`contro ${tinta}`}>
      <span>{nome}</span>
      <div>
        <Barra v={v} max={max} />
        <b>{f(v)}</b>
      </div>
      {solito != null && (
        <div className="solito">
          <Barra v={solito} max={max} />
          <b>
            {f(solito)}
            <small> {dice}</small>
          </b>
        </div>
      )}
    </div>
  );
};
function Notte({ q, fasi }: { q: NonNullable<Quadro['notte']>; fasi?: string }) {
  const l = fasi ? leggiFasi(fasi) : [];
  const tot = l.reduce((s, x) => s + x.min, 0);
  return (
    <>
      <Confronta
        nome={q.da ? `Hai dormito, ${q.da} – ${q.a}` : 'Hai dormito'}
        v={q.min}
        solito={q.solito}
        f={inOre}
        tinta="t-notte"
      />
      {tot > 0 && (
        <div className="ipno" aria-hidden>
          {l.map((x, i) => (
            <i key={i} className={`f-${x.f}`} style={{ flexGrow: x.min / tot }} />
          ))}
        </div>
      )}
    </>
  );
}

export function FoglioCorpo({ giorno, chiudi }: { giorno: string; chiudi: () => void }) {
  const a = useApp();
  const q = quadro(a.a, giorno);
  const o = q.obiettivo,
    m = o.movimento,
    c = o.consumo,
    ab = q.abitudini;
  const oggi = giorno === giornoDi(new Date());
  const p = a.a.profilo();
  const b = bandDi(a.a, giorno);
  const metti = (x: Partial<typeof p>) => void a.metti('profilo', 'io', { ...p, ...x });
  const kgOra = ultimoPeso(a.a, giorno)?.kg;
  const ritmo = ritmoSano(p, kgOra),
    fermo = nonScende(p, kgOra);
  return (
    <Foglio titolo={oggi ? 'Corpo e cibo, oggi' : `Corpo e cibo, ${dataMedia(dataDi(giorno))}`} chiudi={chiudi} alto>
      <div className="capo">
        <span className="kc">
          <b>{o.energia == null ? '–' : n0(o.energia)}</b> kcal
        </span>
        <small>obiettivo del giorno</small>
      </div>
      {o.base != null && (
        <div className="somma">
          <span>
            <b>{n0(o.base)}</b>
            {o.adattato ? 'dal tuo peso e da quello che mangi' : 'il numero scelto da te'}
          </span>
          {o.extra > 0 && (
            <span className="piu">
              <b>+{n0(o.extra)}</b>
              {m.da === 'allenamento'
                ? 'per l’allenamento'
                : m.finora
                  ? 'più mosso del solito, finora'
                  : 'più mosso del solito'}
            </span>
          )}
        </div>
      )}
      {(a.conBand() || m.passi != null || m.kcal != null) && (
        <section className="blocco-c">
          <h3>
            <Watch size={18} />
            Movimento e sonno
          </h3>
          {q.ferma && (
            <p className="detto-da">
              {q.vivo ? '' : `Per questo giorno non ci sono dati. `}La band è ferma dal {dataMedia(dataDi(q.ferma))},{' '}
              {quantoFa(q.ferma)}:{' '}
              {q.vivo ? 'questi sono i suoi numeri di allora.' : 'valgono le tue abitudini di quando la portavi.'}
            </p>
          )}
          {!ab && !q.vivo && (
            <p className="detto-da">Quando arrivano passi e sonno, qui si vede come cambiano il cibo.</p>
          )}
          {m.passi != null && (
            <Confronta
              nome={m.finora ? 'Passi finora' : 'Passi'}
              v={m.passi}
              solito={ab?.passi}
              f={n0}
              tinta="t-moto"
              dice={m.finora ? 'a fine giornata' : undefined}
            />
          )}
          {m.kcal != null && (
            <Confronta
              nome="Calorie di movimento"
              v={m.kcal}
              solito={ab?.kcal}
              f={x => kcal(x)}
              tinta="t-moto"
              dice={m.finora ? 'a fine giornata' : undefined}
            />
          )}
          {q.notte && <Notte q={q.notte} fasi={b?.fasi} />}
          {q.riposo && (
            <Confronta nome="Battito a riposo" v={q.riposo.bpm} solito={q.riposo.solito} f={n0} tinta="t-cuore" />
          )}
          {q.notte?.corta && (
            <p className="nota-g">
              Dopo una notte corta si mangia di più, in media quasi 400 kcal, ma il corpo non ne consuma di più.
              L’obiettivo resta quello.
            </p>
          )}
          <p className="nota-g">
            Le calorie misurate al polso sbagliano parecchio, quindi conta metà della differenza dal tuo solito. Un
            giorno fermo non toglie niente.
          </p>
        </section>
      )}
      {a.conCaffe() && (
        <section className="blocco-c t-caffe">
          <h3>
            <Moon size={18} />
            Caffeina e sonno
          </h3>
          <p>
            {q.caffe.noto ? (
              <>
                Di solito ti addormenti alle <b>{hm(q.caffe.letto)}</b>.
              </>
            ) : (
              <>
                Non so ancora a che ora dormi: conto <b>mezzanotte</b>.
              </>
            )}{' '}
            A quell’ora {oggi ? 'ti restano' : 'ti restavano'} in circolo <b>{n0(q.caffe.aLetto)} mg</b>
            {q.caffe.aLetto > SOGLIA_LETTO ? (
              <>
                , più dei {SOGLIA_LETTO} con cui si dorme bene{oggi ? ': per oggi meglio basta.' : '.'}
              </>
            ) : q.caffe.entro == null && oggi ? (
              <>
                . Un altro caffè adesso ti farebbe superare i {SOGLIA_LETTO} con cui si dorme bene: per oggi meglio
                basta.
              </>
            ) : oggi && q.caffe.entro != null ? (
              <>
                . Un espresso va bene <b>fino alle {hm(q.caffe.entro)}</b>.
              </>
            ) : (
              '.'
            )}
          </p>
        </section>
      )}
      {a.conAcqua() && q.acqua.extra > 0 && (
        <p className="detto-da">
          Per quanto ti sei mosso conviene bere {n0(q.acqua.extra)} ml in più: {virgola(q.acqua.ml / 1000)} litri.
        </p>
      )}
      <section className="blocco-c">
        <h3>
          <Scale size={18} />
          Peso e consumo vero
        </h3>
        {oggi && <Pesata />}
        <FasciaConsumo c={c} obiettivo={o.base} />
        <div className="ritmo">
          <span>Quanto vuoi cambiare</span>
          <div className="passo">
            <button
              aria-label="Meno"
              disabled={fermo && ritmo <= 0}
              onClick={() => metti({ ritmo_kg: Math.round((ritmo - 0.05) * 100) / 100 })}>
              <Minus size={18} />
            </button>
            <b>
              {ritmo > 0 ? '+' : ritmo < 0 ? '−' : ''}
              {virgola(Math.abs(ritmo), 2)} kg<small> a settimana</small>
            </b>
            <button aria-label="Più" onClick={() => metti({ ritmo_kg: Math.round((ritmo + 0.05) * 100) / 100 })}>
              <Plus size={18} />
            </button>
          </div>
        </div>
        {fermo && (
          <p className="nota-g">
            Da qui non si scende: per il tuo peso, la tua età o quello che hai detto in «Su di te», dimagrire è una cosa
            da decidere con un medico.
          </p>
        )}
        <label className="interruttore">
          <span>
            <b>Obiettivo che si adatta</b>
            <small>
              Appena ci sono abbastanza dati, la base viene da peso e pasti. Spento, resta {n0(p.energia_kcal)} kcal.
            </small>
          </span>
          <input
            id="adatta"
            type="checkbox"
            role="switch"
            checked={!p.obiettivo_fisso}
            onChange={e => metti({ obiettivo_fisso: !e.target.checked })}
          />
        </label>
      </section>
    </Foglio>
  );
}
export const dettoCaffe = (q: Quadro['caffe']) => (q.entro == null ? 'basta oggi' : `entro ${hm(q.entro)}`);
