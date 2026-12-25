// Un valore che si regola trascinando in orizzontale. Piano si va di uno in uno, in fretta si copre tutta la barra.
import { useRef, useState, type PointerEvent, type MouseEvent, type KeyboardEvent } from 'react';
import { vibra } from './guscio.ts';

export function useTrascina(o: {
  v: number;
  min: number;
  /** quanto vale la barra intera */ pieno: number;
  fine: (v: number) => void;
}) {
  const [viva, setViva] = useState<number | null>(null);
  const da = useRef<{ x: number; t: number; q: number; l: number; mosso: boolean } | null>(null);
  const mosso = useRef(false);
  const ultimo = useRef(o.v);
  const limita = (q: number) => Math.max(o.min, Math.min(o.pieno * 3, q));
  const lascia = (salva: boolean) => {
    const d = da.current;
    da.current = null;
    if (!d?.mosso) return;
    const q = Math.round(d.q);
    setViva(null);
    if (salva && q !== Math.round(o.v)) o.fine(q);
  };
  return {
    /** quello da mostrare: il valore vero, o quello sotto il dito */
    v: viva ?? o.v,
    tira: viva != null,
    gesti: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        mosso.current = false;
        if (e.button) return;
        da.current = { x: e.clientX, t: e.timeStamp, q: o.v, l: e.currentTarget.clientWidth, mosso: false };
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const d = da.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (!d.mosso) {
          if (Math.abs(dx) < 7) return;
          d.mosso = mosso.current = true;
          d.x = e.clientX;
          d.t = e.timeStamp;
          e.currentTarget.setPointerCapture(e.pointerId);
          setViva(o.v);
          return;
        }
        const passo = Math.abs(dx) / Math.max(1, e.timeStamp - d.t);
        const f = Math.max(0, Math.min(1, (passo - 0.12) / 0.4));
        const piano = Math.min(0.5, o.pieno / d.l);
        d.q = limita(d.q + dx * (piano + (o.pieno / d.l - piano) * f));
        d.x = e.clientX;
        d.t = e.timeStamp;
        const q = Math.round(d.q);
        if (q !== ultimo.current) {
          if (Math.floor(q / (o.pieno / 20)) !== Math.floor(ultimo.current / (o.pieno / 20))) vibra(4);
          ultimo.current = q;
          setViva(q);
        }
      },
      onPointerUp: () => lascia(true),
      onPointerCancel: () => lascia(false),
      // Alzare il dito dopo aver trascinato non è un tocco sul pulsante che c'era sotto.
      onClickCapture: (e: MouseEvent) => {
        if (!mosso.current) return;
        mosso.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
    },
    tasti: {
      role: 'slider' as const,
      tabIndex: 0,
      'aria-valuemin': o.min,
      'aria-valuemax': Math.round(o.pieno),
      'aria-valuenow': Math.round(viva ?? o.v),
      onKeyDown: (e: KeyboardEvent) => {
        const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (!s) return;
        e.preventDefault();
        o.fine(Math.round(limita(o.v + s * (e.shiftKey ? o.pieno / 20 : 1))));
      },
    },
  };
}
