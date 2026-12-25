// Il peso e quanto consumi: la linea che conta, dove porta, e quanto ci si può fidare.
import { useEffect, useMemo, useState } from 'react';
import { Flag, Minus, Plus } from 'lucide-react';
import { dataDi, giornoDi, spostaGiorno } from '../../nucleo/calcoli.ts';
import { pesoLiscio, previsione, type Consumo } from '../../nucleo/corpo.ts';
import { useApp } from './stato.ts';
import { Barra, dataBreve, dataMedia, kcal, n0, n1, useLarghezza } from './pezzi.tsx';
import { Scheda } from './grafici.tsx';
import { vibra } from './guscio.ts';

const t = (g: string) => dataDi(g).getTime() / 864e5;

/** Le pesate sono punti, la linea è il peso senza i su e giù, i trattini sono dove porta se continua così. */
export function GraficoPeso({ larga }: { larga?: boolean }) {
  const a = useApp();
  const v = a.versione();
  const oggi = giornoDi(new Date());
  const [r, L] = useLarghezza<HTMLDivElement>();
  const { punti, linea, p } = useMemo(() => {
    const da = spostaGiorno(oggi, -180);
    const linea = pesoLiscio(a.a).filter(x => x.giorno >= da);
    return {
      linea,
      punti: linea.map(x => ({ ...x, kg: a.a.prendi('peso', x.giorno)!.d.kg })),
      p: previsione(a.a, oggi),
    };
  }, [v, oggi]);
  const meta = a.a.profilo().peso_meta;
  if (punti.length < 2)
    return (
      <Scheda larga={larga} t="Peso" dice={punti[0] && <b>{n1(punti[0].kg)} kg</b>}>
        <p className="dettaglio">
          {punti.length ? 'Con la seconda pesata comincia la linea.' : 'Basta una pesata a settimana, al mattino.'}
        </p>
      </Scheda>
    );
  const H = 168,
    sotto = 20,
    ultimo = linea.at(-1)!;
  const arrivo = p && meta ? (p.quando ?? null) : null;
  const x0 = t(punti[0].giorno),
    x1 = Math.max(t(oggi), arrivo ? Math.min(t(arrivo), t(oggi) + Math.max(28, (t(oggi) - x0) * 0.8)) : 0);
  const tutti = [...punti.map(x => x.kg), ...(meta && Math.abs(meta - ultimo.kg) < 12 ? [meta] : [])];
  const lo = Math.min(...tutti) - 0.4,
    hi = Math.max(...tutti) + 0.4;
  const x = (g: number) => 6 + ((g - x0) / Math.max(1, x1 - x0)) * (L - 12),
    y = (kg: number) => 10 + ((hi - kg) / (hi - lo)) * (H - sotto - 16);
  const via = linea.map((q, i) => `${i ? 'L' : 'M'}${x(t(q.giorno)).toFixed(1)},${y(q.kg).toFixed(1)}`).join('');
  const futuro = p && arrivo ? ultimo.kg + p.alGiorno * (x1 - t(ultimo.giorno)) : null;
  const mese = linea.filter(q => q.giorno <= spostaGiorno(ultimo.giorno, -21)).at(-1);
  return (
    <Scheda
      larga={larga}
      className="t-corpo"
      t="Peso"
      dice={
        <b>
          {n1(ultimo.kg)} kg<small> senza i su e giù</small>
        </b>
      }
      sotto={
        <>
          I punti sono le pesate, la linea è quella da guardare.
          {mese &&
            ` ${Math.abs(ultimo.kg - mese.kg) < 0.15 ? 'Fermo' : `${ultimo.kg > mese.kg ? '+' : '−'}${n1(Math.abs(ultimo.kg - mese.kg))} kg`} dal ${dataMedia(dataDi(mese.giorno))}.`}
        </>
      }>
      <div ref={r} className="peso-g" style={{ height: H }}>
        {L > 0 && (
          <svg width={L} height={H} role="img" aria-label={`Peso: ${n1(ultimo.kg)} kg, da ${punti.length} pesate`}>
            {meta && meta > lo && meta < hi && (
              <>
                <line x1="0" x2={L} y1={y(meta)} y2={y(meta)} className="meta" />
                <text x="0" y={y(meta) - 7} className="et">
                  {n1(meta)} kg
                </text>
              </>
            )}
            {futuro != null && (
              <line x1={x(t(ultimo.giorno))} y1={y(ultimo.kg)} x2={x(x1)} y2={y(futuro)} className="avanti" />
            )}
            <path d={via} className="linea-p" />
            {punti.map(q => (
              <circle key={q.giorno} cx={x(t(q.giorno))} cy={y(q.kg)} r="3.5" className="pesata-p" />
            ))}
            <circle cx={x(t(ultimo.giorno))} cy={y(ultimo.kg)} r="6" className="ora-p" />
            <text x="0" y={H - 3} className="t">
              {dataBreve(dataDi(punti[0].giorno))}
            </text>
            <text x={L} y={H - 3} textAnchor="end" className="t">
              {dataBreve(new Date(x1 * 864e5))}
            </text>
          </svg>
        )}
      </div>
    </Scheda>
  );
}

/** Dove si vuole arrivare. Facoltativo: senza meta il grafico resta com'è. */
export function Meta() {
  const a = useApp();
  const p = a.a.profilo();
  const ultimo = pesoLiscio(a.a).at(-1)?.kg;
  const f = previsione(a.a, giornoDi(new Date()));
  if (!ultimo) return null;
  const metti = (kg?: number) => {
    vibra(4);
    void a.metti('profilo', 'io', { ...p, peso_meta: kg == null ? undefined : Math.round(kg * 2) / 2 });
  };
  if (!p.peso_meta)
    return (
      <button type="button" className="secondario" onClick={() => metti(ultimo)}>
        <Flag size={18} />
        Voglio arrivare a un peso
      </button>
    );
  const magro = p.altezza_cm && p.peso_meta < 18.5 * (p.altezza_cm / 100) ** 2;
  return (
    <div className="meta-p">
      <div className="ritmo">
        <span>La mia meta</span>
        <div className="passo">
          <button type="button" aria-label="Mezzo chilo in meno" onClick={() => metti(p.peso_meta! - 0.5)}>
            <Minus size={18} />
          </button>
          <b>{n1(p.peso_meta)} kg</b>
          <button type="button" aria-label="Mezzo chilo in più" onClick={() => metti(p.peso_meta! + 0.5)}>
            <Plus size={18} />
          </button>
        </div>
      </div>
      <p className="nota-g">
        {magro
          ? 'Per la tua altezza questo peso è sotto la soglia di sottopeso: non faccio previsioni per arrivarci. Se è il tuo caso, parlane con un medico.'
          : Math.abs(p.peso_meta - ultimo) < 0.3
            ? 'Ci sei.'
            : !f
              ? 'Per dirti quando servono almeno quattro pesate in due settimane.'
              : f.quando
                ? `Se continua come nelle ultime settimane, intorno al ${dataMedia(dataDi(f.quando))}${f.presto && f.tardi ? `, fra il ${dataMedia(dataDi(f.presto))} e il ${dataMedia(dataDi(f.tardi))}` : ''}.${f.tardi ? '' : ' La data è incerta: il ritmo è vicino a zero.'}`
                : `Adesso il peso ${Math.abs(f.alGiorno * 7) < 0.05 ? 'è fermo' : 'va dall’altra parte'}: con questo ritmo non ci arrivi.`}{' '}
        <button type="button" className="link" onClick={() => metti()}>
          Togli la meta
        </button>
      </p>
    </div>
  );
}

/** Quanto consumi davvero, con la fascia in cui sta il numero vero; oppure quanto manca per saperlo. */
export function FasciaConsumo({ c, obiettivo }: { c: Consumo; obiettivo?: number | null }) {
  if (c.kcal == null) {
    const cose = [
      ['Pesate', c.pesate, 3],
      ['Giorni fra la prima e l’ultima', c.durata, 14],
      ['Giorni completi', c.giorni, 10],
    ] as const;
    return (
      <div className="fascia">
        <p>Per sapere quanto consumi tu, e non una persona media, servono:</p>
        {cose.map(([nome, v, max]) => (
          <div className="striscia" key={nome}>
            <span>{nome}</span>
            <Barra v={v} max={max} />
            <b>
              {n0(Math.min(v, max))}
              <small> di {max}</small>
            </b>
          </div>
        ))}
        {cose.every(([, v, m]) => v >= m) && <p className="dettaglio">Mancano {c.manca.join(', ')}.</p>}
      </div>
    );
  }
  const kc = c.kcal;
  return <Fascia kc={kc} c={c} obiettivo={obiettivo} />;
}
let chiesto = 0;
/** Il consumo è un conto. Il margine no: lo stima il modello guardando com'è fatto il diario, e resta finché il numero non cambia. */
function Fascia({ kc, c, obiettivo }: { kc: number; c: Consumo; obiettivo?: number | null }) {
  const a = useApp();
  const m = a.a.prendi('margine', 'consumo')?.d;
  const buono =
    m && Math.abs(m.per - kc) <= 60 && kc >= m.min && kc <= m.max && m.giorno >= spostaGiorno(giornoDi(new Date()), -14)
      ? m
      : null;
  const [stato, setStato] = useState<'chiede' | 'no' | null>(null);
  const chiedi = () => {
    setStato('chiede');
    void a
      .stimaMargine()
      .then(() => setStato(null))
      .catch(() => setStato('no'));
  };
  useEffect(() => {
    // Una volta sola per numero: riaprire la pagina non rifà la domanda.
    if (buono || !a.puoChiedere() || chiesto === Math.round(kc)) return;
    chiesto = Math.round(kc);
    chiedi();
  }, [kc, !!buono]);
  const lo = buono?.min ?? kc,
    hi = buono?.max ?? kc;
  const da = Math.min(lo, obiettivo ?? lo) - 180,
    fino = Math.max(hi, obiettivo ?? hi) + 180;
  const q = (x: number) => `${((x - da) / (fino - da)) * 100}%`;
  return (
    <div className="fascia">
      <p>
        Consumi circa <b>{kcal(kc)} kcal</b> al giorno
        {buono && (
          <>
            ,{' '}
            <b>
              fra {kcal(lo)} e {kcal(hi)}
            </b>
          </>
        )}
        .
      </p>
      <div
        className="righello"
        role="img"
        aria-label={`${kcal(kc)} kcal${buono ? `, fra ${kcal(lo)} e ${kcal(hi)}` : ''}${obiettivo ? `, obiettivo ${kcal(obiettivo)}` : ''}`}>
        {buono && <i className="tratto" style={{ left: q(lo), width: `${((hi - lo) / (fino - da)) * 100}%` }} />}
        <i className="centro" style={{ left: q(kc) }} />
        {obiettivo != null && (
          <span className={`ob ${(obiettivo - da) / (fino - da) > 0.7 ? 'sx' : ''}`} style={{ left: q(obiettivo) }}>
            <i />
            obiettivo
          </span>
        )}
      </div>
      {buono ? (
        <small>
          Margine stimato dal modello
          {buono.perche ? `: ${buono.perche.charAt(0).toLowerCase()}${buono.perche.slice(1)}` : '.'}
        </small>
      ) : stato === 'chiede' && a.puoChiedere() ? (
        <small>Il modello sta stimando il margine d’errore…</small>
      ) : (
        <button type="button" className="secondario" onClick={chiedi}>
          {a.puoChiedere() ? 'Stima il margine d’errore' : 'Chiedi il margine d’errore alla chat'}
        </button>
      )}
      <small>
        Il numero viene da {c.giorni} giorni completi e {c.pesate} pesate: in media {kcal(c.mangiato!)} kcal mangiate, e
        il peso{' '}
        {Math.abs(c.ritmo!) < 0.05
          ? 'fermo'
          : `a ${c.ritmo! > 0 ? '+' : '−'}${Math.abs(c.ritmo!).toFixed(2).replace('.', ',')} kg a settimana`}
        .
      </small>
    </div>
  );
}
