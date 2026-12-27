// Il margine d'errore, disegnato sempre allo stesso modo: pieno fin dove è certo, trasparente dove può arrivare, una linea su quanto si stima.
import { useState } from 'react';
import type { Fascia } from '../../nucleo/margine.ts';
import { kcal, n0 } from './pezzi.tsx';
import { useTreMani, type Mano } from './tre-mani.ts';
import { vibra } from './guscio.ts';

const pc = (x: number, max: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
export function FasciaMargine({
  f,
  inizia,
  muovi,
  fine,
}: {
  f: Fascia;
  inizia: () => void;
  muovi: (m: Mano, kcal: number) => void;
  fine: (m: Mano) => void;
}) {
  // Mentre si tira la scala sta ferma, altrimenti la barra scapperebbe da sotto il dito.
  const larga = Math.max(f.max * 1.25, f.val * 1.5);
  const [ferma, setFerma] = useState<number | null>(null);
  const max = ferma ?? larga;
  const t = useTreMani({
    p: f,
    scala: max,
    inizia: () => {
      setFerma(larga);
      inizia();
    },
    muovi: (m, v) => {
      vibra(2);
      muovi(m, v);
    },
    fine: m => {
      setFerma(null);
      fine(m);
    },
    tocco: () => setFerma(null),
  });
  return (
    <div className={`fascia-m ${t.mano ? 'in-mano' : ''}`}>
      <div
        className="tocca"
        role="slider"
        tabIndex={0}
        aria-label="Calorie del pasto"
        aria-valuemin={0}
        aria-valuemax={Math.round(max)}
        aria-valuenow={Math.round(f.val)}
        aria-valuetext={`Stimate ${kcal(f.val)} kcal, almeno ${kcal(f.min)}, al massimo ${kcal(f.max)}`}
        {...t.gesti}
        onKeyDown={t.frecce(10)}>
        <div>
          <i className="forse" style={{ width: pc(f.max, max) }} />
          <i className="certo" style={{ width: pc(f.min, max) }} />
          <i className={`mano ${t.mano === 'min' ? 'viva' : ''}`} style={{ left: pc(f.min, max) }} />
          <i className={`mano ${t.mano === 'max' ? 'viva' : ''}`} style={{ left: pc(f.max, max) }} />
          <i className={`stima ${t.mano === 'val' ? 'viva' : ''}`} style={{ left: pc(f.val, max) }} />
        </div>
      </div>
      <p>
        <span className={t.mano === 'min' ? 'viva' : ''}>
          almeno <b>{kcal(f.min)}</b>
        </span>
        <span className={t.mano === 'max' ? 'viva' : ''}>
          al massimo <b>{kcal(f.max)}</b>
        </span>
      </p>
    </div>
  );
}
/** «20–29» se il dubbio si vede, altrimenti il numero e basta. */
export const fra = (f: Fascia | null | undefined, v: number | null | undefined) =>
  f && n0(f.min) !== n0(f.max) ? `${n0(f.min)}–${n0(f.max)}` : n0(v);
/** La stessa cosa in piccolo, accanto a un pasto. */
export const MiniMargine = ({ f }: { f: Fascia }) => (
  <i className="mini-m" aria-hidden>
    <i className="forse" />
    <i className="certo" style={{ width: pc(f.min, f.max) }} />
    <i className="stima" style={{ left: pc(f.val, f.max) }} />
  </i>
);
