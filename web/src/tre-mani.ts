// Una barra con tre cose da prendere: il minimo, la linea della stima e il massimo. Il dito prende quella su cui si posa.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

export type Mano = 'min' | 'val' | 'max';
export interface Punti {
  min: number;
  val: number;
  max: number;
}
/** Quanto si può sbagliare mira, in pixel: un dito non è una freccia. */
const MIRA = 26;
/** Gli estremi si prendono solo se ci sono, e fino a metà strada dalla linea. Tutto il resto della barra muove la stima. */
export function manoPer(x: number, p: Punti, largo: number, scala: number): Mano {
  if (p.max - p.min <= 0) return 'val';
  const px = (v: number) => (v / scala) * largo;
  const [a, v, b] = [px(p.min), px(p.val), px(p.max)];
  // Se un estremo è vicinissimo alla linea, si prende da fuori: lì il dito non può voler dire altro.
  if (x <= Math.min((a + v) / 2, v - 5) && x >= a - MIRA) return 'min';
  if (x >= Math.max((v + b) / 2, v + 5) && x <= b + MIRA) return 'max';
  return 'val';
}

export function useTreMani(o: {
  p: Punti;
  /** quanto vale la barra intera */ scala: number;
  muovi: (m: Mano, v: number) => void;
  inizia?: () => void;
  fine: (m: Mano) => void;
  tocco?: () => void;
}) {
  const [mano, setMano] = useState<Mano | null>(null);
  const da = useRef<{ x: number; m: Mano; v: number; l: number; mosso: boolean } | null>(null);
  const lascia = (tocco: boolean) => {
    const d = da.current;
    da.current = null;
    setMano(null);
    if (d?.mosso) o.fine(d.m);
    else if (d && tocco) o.tocco?.();
  };
  return {
    mano,
    gesti: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.button) return;
        const b = e.currentTarget.getBoundingClientRect();
        const m = manoPer(e.clientX - b.left, o.p, b.width, o.scala);
        o.inizia?.();
        da.current = { x: e.clientX, m, v: o.p[m], l: b.width, mosso: false };
        // Si illumina subito: prima di tirare si vede che cosa si è preso.
        if (m !== 'val') setMano(m);
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const d = da.current;
        if (!d) return;
        if (!d.mosso) {
          if (Math.abs(e.clientX - d.x) < 6) return;
          d.mosso = true;
          d.x = e.clientX;
          setMano(d.m);
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
        o.muovi(d.m, d.v + ((e.clientX - d.x) / d.l) * o.scala);
      },
      onPointerUp: () => lascia(true),
      onPointerCancel: () => lascia(false),
    },
    frecce: (passo: number) => (e: KeyboardEvent) => {
      const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!s) return;
      e.preventDefault();
      o.inizia?.();
      o.muovi('val', o.p.val + s * passo * (e.shiftKey ? 5 : 1));
      o.fine('val');
    },
  };
}
