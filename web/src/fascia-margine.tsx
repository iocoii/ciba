// Il margine d'errore, disegnato sempre allo stesso modo: pieno fin dove è certo, trasparente dove può arrivare, una linea su quanto si stima.
import type { Fascia } from '../../nucleo/margine.ts';
import { kcal } from './pezzi.tsx';

const pc = (x: number, max: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
export function FasciaMargine({ f }: { f: Fascia }) {
  const max = f.max * 1.12;
  return (
    <div
      className="fascia-m"
      role="img"
      aria-label={`Stimate ${kcal(f.val)} kcal. Sicure almeno ${kcal(f.min)}, al massimo ${kcal(f.max)}`}>
      <div>
        <i className="forse" style={{ width: pc(f.max, max) }} />
        <i className="certo" style={{ width: pc(f.min, max) }} />
        <i className="stima" style={{ left: pc(f.val, max) }} />
      </div>
      <p>
        <span>
          almeno <b>{kcal(f.min)}</b>
        </span>
        <span>
          al massimo <b>{kcal(f.max)}</b>
        </span>
      </p>
    </div>
  );
}
/** La stessa cosa in piccolo, accanto a un pasto. */
export const MiniMargine = ({ f }: { f: Fascia }) => (
  <i className="mini-m" aria-hidden>
    <i className="forse" />
    <i className="certo" style={{ width: pc(f.min, f.max) }} />
    <i className="stima" style={{ left: pc(f.val, f.max) }} />
  </i>
);
