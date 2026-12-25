import { vaiA } from './vetrina.ts';
/** In cima al diario d'esempio: si deve sempre sapere che non è vero. */
export const FasciaEsempio = () => (
  <aside className="fascia-esempio">
    <span>
      <b>Diario d’esempio.</b> Dati inventati, tocca pure tutto.
    </span>
    <button onClick={() => vaiA('')}>Inizia il tuo</button>
  </aside>
);
