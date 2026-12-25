import { useEffect, useMemo, useRef, useState } from 'react';
import type { Nutriente, Riga } from '../../nucleo/tipi.ts';
import { valoreVoce } from '../../nucleo/calcoli.ts';
import { n0, useLarghezza } from './pezzi.tsx';
import { vibra } from './guscio.ts';
import type { Fascia } from '../../nucleo/margine.ts';

/** Porta un elenco di numeri verso quelli nuovi, interrompibile a metà. */
function useFluido(meta: number[], ms = 420): number[] {
  const [v, setV] = useState(meta);
  const ora = useRef(meta);
  const k = meta.join();
  useEffect(() => {
    const da = meta.map((_, i) => ora.current[i] ?? ora.current.at(-1) ?? 0);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ora.current = meta;
      setV(meta);
      return;
    }
    const t0 = performance.now();
    let g = 0;
    const f = (t: number) => {
      const q = Math.min(1, (t - t0) / ms),
        e = 1 - Math.pow(1 - q, 4);
      ora.current = meta.map((m, i) => da[i] + (m - da[i]) * e);
      setV(ora.current);
      if (q < 1) g = requestAnimationFrame(f);
    };
    g = requestAnimationFrame(f);
    return () => cancelAnimationFrame(g);
  }, [k]);
  return v.length === meta.length ? v : meta;
}
const ore = (o: string) => Number(o.slice(0, 2)) + Number(o.slice(3, 5)) / 60;

/** La giornata ora per ora: quanto si è accumulato, pasto dopo pasto, rispetto al riferimento. Si scorre col dito. */
export function Curva({
  pasti,
  k,
  unita,
  rif,
  adesso,
  fasce,
  suPasto,
  evidenzia,
}: {
  pasti: Riga<'pasto'>[];
  k: Nutriente;
  unita: string;
  rif: number | null;
  adesso: number | null;
  /** fra quanto e quanto può stare ogni pasto, se qualcuno l'ha stimato */ fasce?: Map<string, Fascia>;
  suPasto?: (id: string) => void;
  evidenzia?: (id: string | null) => void;
}) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const H = 132,
    sopra = 18,
    sotto = 20;
  const [dito, setDito] = useState<number | null>(null);
  const passi = useMemo(() => {
    let s = 0,
      lo = 0,
      hi = 0;
    return pasti.map(p => {
      const q = p.d.voci.reduce((t, v) => t + (valoreVoce(v, k) ?? 0), 0);
      const f = fasce?.get(p.id);
      s += q;
      lo += f?.min ?? q;
      hi += f?.max ?? q;
      return { id: p.id, titolo: p.d.titolo, ora: ore(p.d.ora), testo: p.d.ora, q, tot: s, lo, hi };
    });
  }, [pasti, k, fasce]);
  const da = Math.min(6, adesso == null ? 6 : Math.floor(adesso), ...passi.map(p => Math.floor(p.ora))),
    a = 24;
  const max = Math.max(rif ?? 0, passi.at(-1)?.hi ?? 0, 1) * 1.1;
  const v = useFluido([max, rif ?? 0, ...passi.flatMap(p => [p.tot, p.lo, p.hi])]);
  const [M, R, ...tutti] = v;
  const T = passi.map((_, i) => tutti[i * 3]);
  const x = (o: number) => 2 + ((o - da) / (a - da)) * (L - 4);
  const y = (q: number) => H - sotto - (q / M) * (H - sopra - sotto);
  const fine = Math.max(adesso ?? a, passi.at(-1)?.ora ?? 0);
  let d = `M${x(da)},${y(0)}`;
  let prec = 0;
  passi.forEach((p, i) => {
    // gli angoli si stringono quando due pasti sono vicini
    const t = T[i] ?? p.tot,
      X = x(p.ora),
      Y0 = y(prec),
      Y1 = y(t),
      dy = Math.abs(Y0 - Y1) / 2;
    const c0 = Math.max(0, Math.min(9, dy, (X - (i ? x(passi[i - 1].ora) : x(da))) / 2)),
      c1 = Math.max(0, Math.min(9, dy, ((i + 1 < passi.length ? x(passi[i + 1].ora) : L) - X) / 2));
    d += `H${X - c0}Q${X},${Y0} ${X},${Y0 - c0}V${Y1 + c1}Q${X},${Y1} ${X + c1},${Y1}`;
    prec = t;
  });
  const X1 = Math.max(x(fine), passi.length ? Math.min(L - 2, x(passi.at(-1)!.ora) + 9) : 0);
  d += `H${X1}`;
  // La fascia sale a gradini con i pasti: sopra il massimo, sotto il minimo.
  const largo = fasce?.size
    ? passi.map((p, i) => ({
        da: x(p.ora),
        a: i + 1 < passi.length ? x(passi[i + 1].ora) : X1,
        lo: y(tutti[i * 3 + 1] ?? p.lo),
        hi: y(tutti[i * 3 + 2] ?? p.hi),
      }))
    : [];
  const fascia = largo.length
    ? `M${largo.map(s => `${s.da},${s.hi}H${s.a}`).join('L')}L${[...largo]
        .reverse()
        .map(s => `${s.a},${s.lo}H${s.da}`)
        .join('L')}Z`
    : '';
  const ult = largo.at(-1);
  const scelto =
    dito == null
      ? null
      : passi.reduce<(typeof passi)[0] | null>(
          (b, p) => (!b || Math.abs(p.ora - dito) < Math.abs(b.ora - dito) ? p : b),
          null,
        );
  const prima = useRef<string | null>(null);
  useEffect(() => {
    if (scelto?.id !== prima.current) {
      prima.current = scelto?.id ?? null;
      if (scelto) vibra(6);
      evidenzia?.(scelto?.id ?? null);
    }
  }, [scelto?.id]);
  const muovi = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    setDito(da + ((e.clientX - b.left) / b.width) * (a - da));
  };
  return (
    <div
      ref={r}
      className="curva"
      onPointerDown={muovi}
      onPointerMove={e => {
        if (e.pointerType === 'mouse' || e.buttons) muovi(e);
      }}
      onPointerUp={e => {
        if (e.pointerType !== 'mouse') setDito(null);
      }}
      onPointerLeave={() => setDito(null)}
      onPointerCancel={() => setDito(null)}
      onClick={() => scelto && suPasto?.(scelto.id)}>
      {L > 0 && (
        <svg
          width={L}
          height={H}
          role="img"
          aria-label={`Andamento della giornata: ${passi.map(p => `${p.testo} ${p.titolo} ${n0(p.q)} ${unita}`).join('; ') || 'nessun pasto'}`}>
          <defs>
            <linearGradient id="sfuma" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".26" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          {(da < 5 ? [da, 6, 12, 18] : [6, 12, 18])
            .filter(o => o >= da)
            .map(o => (
              <text key={o} x={x(o)} y={H - 3} className="ora" textAnchor={o === da ? 'start' : 'middle'}>
                {o}
              </text>
            ))}
          <text x={L - 2} y={H - 3} className="ora" textAnchor="end">
            24
          </text>
          {rif ? (
            <>
              <line x1="0" x2={L} y1={y(R)} y2={y(R)} className="rif" />
              {/* a sinistra: di sera, a destra ci arriva la curva */}
              <text x={2} y={y(R) - 6} className="rif-t">
                {n0(rif)} {unita}
              </text>
            </>
          ) : null}
          {passi.length > 0 && <path d={`${d}V${y(0)}H${x(da)}Z`} fill="url(#sfuma)" />}
          {fascia && <path d={fascia} className="margine-c" />}
          {ult && ult.lo - ult.hi > 6 && (
            <path
              d={`M${X1 - 4},${ult.hi}H${X1 + 4}M${X1},${ult.hi}V${ult.lo}M${X1 - 4},${ult.lo}H${X1 + 4}`}
              className="baffo"
            />
          )}
          <path d={d} className="linea" />
          {passi.map((p, i) => (
            <circle
              key={p.id}
              cx={x(p.ora)}
              cy={y(T[i] ?? p.tot)}
              r={scelto?.id === p.id ? 6 : 3.5}
              className={`punto ${scelto?.id === p.id ? 'si' : ''}`}
            />
          ))}
          {adesso != null && <circle cx={X1} cy={y(prec)} r="4.5" className="ora-qui" />}
        </svg>
      )}
      {scelto && (
        <div className="cartellino" style={{ left: Math.max(76, Math.min(L - 76, x(scelto.ora))) }}>
          <b>
            +{n0(scelto.q)} {unita}
          </b>
          <span>
            {scelto.testo} {scelto.titolo}
          </span>
        </div>
      )}
    </div>
  );
}
