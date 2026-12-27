import { aSpanne, incerto } from '../../nucleo/margine.ts';
import type { Nutriente } from '../../nucleo/tipi.ts';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { app, useApp } from './stato.ts';
import { urlFoto } from './foto.ts';

const NF = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const N1 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
export const n0 = (x: number | null | undefined) => (x == null ? '–' : NF.format(x));
export const n1 = (x: number | null | undefined) => (x == null ? '–' : x >= 100 ? NF.format(x) : N1.format(x));
/** Le calorie stimate non hanno senso all'unità: si leggono alla decina. */
export const kcal = (x: number | null | undefined) =>
  x == null ? '–' : NF.format(x < 100 ? x : Math.round(x / 10) * 10);

/** Un totale stimato: le calorie alla decina, i grammi interi, vitamine e minerali solo a spanne. */
export const stima = (k: Nutriente, x: number | null | undefined) =>
  x == null
    ? '–'
    : k === 'energia_kcal'
      ? kcal(x)
      : incerto(k)
        ? x > 0
          ? `~${n1(aSpanne(x))}`
          : '0'
        : x >= 10
          ? n0(x)
          : n1(x);

export function Foto({ id, className, onClick }: { id: string; className?: string; onClick?: () => void }) {
  const [u, setU] = useState<string | null>(null);
  const a = useApp();
  useEffect(() => {
    let vivo = true;
    if (!u)
      void urlFoto(id, app.fotoDaNodi).then(x => {
        if (vivo) setU(x);
      });
    return () => {
      vivo = false;
    };
  }, [id, a.online]);
  return u ? (
    <img src={u} alt="Foto del pasto" className={className} onClick={onClick} draggable={false} />
  ) : (
    <span className={`${className ?? ''} manca`} />
  );
}

/** Un numero che scorre al valore nuovo. */
export function Rulli({ v }: { v: string }) {
  return (
    <span className="rulli" role="text" aria-label={v}>
      {[...v].map((c, i) => {
        const d = '0123456789'.indexOf(c);
        const k = v.length - i;
        return d < 0 ? (
          <span key={`s${k}`} aria-hidden>
            {c}
          </span>
        ) : (
          <span key={k} className="rullo" aria-hidden>
            <span style={{ transform: `translateY(-${d * 10}%)`, transitionDelay: `${(v.length - i) * 25}ms` }}>
              {[...'0123456789'].map(x => (
                <i key={x}>{x}</i>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function Barra({ v, max, className }: { v: number; max: number; className?: string }) {
  const q = max > 0 ? v / max : 0;
  return (
    <span className={`barra ${className ?? ''}`} aria-hidden>
      <i style={{ transform: `scaleX(${Math.min(1, q)})` }} />
    </span>
  );
}

/** Il foglio che sale dal basso (sul PC sta a destra). Si chiude trascinandolo, con Esc o col tasto indietro. */
export function Foglio({
  titolo,
  chiudi,
  children,
  alto,
}: {
  titolo: string;
  chiudi: () => void;
  children: ReactNode;
  alto?: boolean;
}) {
  const r = useRef<HTMLDivElement>(null);
  const [y, setY] = useState(0);
  const [via, setVia] = useState(false);
  const da = useRef<{ y: number; t: number } | null>(null);
  const esci = () => {
    setVia(true);
    setTimeout(chiudi, 190);
  };
  useEffect(() => {
    const prima = document.activeElement as HTMLElement | null;
    r.current?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') esci();
    };
    addEventListener('keydown', k);
    return () => {
      removeEventListener('keydown', k);
      prima?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div
      className={`velo ${via ? 'via' : ''}`}
      onClick={e => {
        if (e.target === e.currentTarget) esci();
      }}>
      <div
        ref={r}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={titolo}
        className={`foglio ${alto ? 'alto' : ''}`}
        style={y ? { transform: `translateY(${y}px)`, transition: 'none' } : undefined}>
        <header
          className="maniglia"
          onPointerDown={e => {
            if ((e.target as HTMLElement).closest('button')) return;
            da.current = { y: e.clientY, t: performance.now() };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e => {
            if (da.current) setY(Math.max(0, e.clientY - da.current.y));
          }}
          onPointerUp={e => {
            if (!da.current) return;
            const d = e.clientY - da.current.y,
              v = d / (performance.now() - da.current.t);
            da.current = null;
            if (d > 130 || v > 0.7) esci();
            else setY(0);
          }}
          onPointerCancel={() => {
            da.current = null;
            setY(0);
          }}>
          <span className="presa" />
          <h2>{titolo}</h2>
          <button className="tondo" onClick={esci} aria-label="Chiudi">
            <X size={20} />
          </button>
        </header>
        <div className="dentro">{children}</div>
      </div>
    </div>
  );
}
export function Avviso() {
  const a = useApp();
  const v = a.avviso;
  return (
    <div className="avvisi" role="status" aria-live="polite">
      {v && (
        <div key={v.id} className={`avviso ${v.tono ?? ''}`}>
          <span>{v.testo}</span>
          {v.azione && (
            <button
              onClick={() => {
                v.azione!.fai();
                a.avviso = null;
                a.cambia();
              }}>
              {v.azione.nome}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export function useLarghezza<T extends HTMLElement>() {
  const r = useRef<T>(null);
  const [l, setL] = useState(0);
  useLayoutEffect(() => {
    const e = r.current;
    if (!e) return;
    const o = new ResizeObserver(() => setL(Math.round(e.clientWidth)));
    o.observe(e);
    setL(e.clientWidth);
    return () => o.disconnect();
  }, []);
  return [r, l] as const;
}
const DG = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }),
  DC = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' }),
  DB = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
export const dataLunga = (d: Date) => DG.format(d);
export const dataMedia = (d: Date) => DC.format(d);
export const dataBreve = (d: Date) => DB.format(d);
export const maiusc = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
