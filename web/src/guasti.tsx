// Come si vedono le cose da sistemare: una alla volta in Oggi, tutte nelle Impostazioni.
import { ChevronRight, TriangleAlert } from 'lucide-react';
import { app, useApp } from './stato.ts';
import { daSistemare, type DaFare } from './sistemare.ts';
import type { Vai } from './main.tsx';

const esegui = (f: () => Promise<unknown>) => void f().catch(e => app.di((e as Error).message, undefined, 'errore'));
function Guasto({ x, apri }: { x: DaFare; apri: Vai['apri'] }) {
  return (
    <article className="guasto">
      <TriangleAlert size={20} />
      <div>
        <b>{x.t}</b>
        <p>{x.dice}</p>
        <div className="fila">
          {x.fai ? (
            <button className="principale" onClick={() => esegui(x.fai!.fai)}>
              {x.fai.nome}
            </button>
          ) : (
            <button className="principale" onClick={() => apri({ tipo: 'imp', k: x.dove })}>
              Sistema <ChevronRight size={17} />
            </button>
          )}
          {x.lascia && (
            <button className="link" onClick={() => esegui(x.lascia!.fai)}>
              {x.lascia.nome}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
export function GuastoInOggi({ apri }: { apri: Vai['apri'] }) {
  const x = daSistemare(useApp()).find(y => y.grave);
  return x ? <Guasto x={x} apri={apri} /> : null;
}
export function TuttiGuasti({ apri }: { apri: Vai['apri'] }) {
  const l = daSistemare(useApp());
  return l.length ? (
    <section className="guasti" aria-label="Da sistemare">
      {l.map(x => (
        <Guasto key={x.id} x={x} apri={apri} />
      ))}
    </section>
  ) : null;
}
