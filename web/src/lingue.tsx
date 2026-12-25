// La lingua si sceglie qui. Cambiandola la pagina si riapre, perché molti testi si leggono una volta sola.
import { LINGUA, LINGUE, type Lingua } from '../../nucleo/lingua.ts';
import { nativo, telefono, vibra } from './guscio.ts';

async function parla(l: Lingua) {
  if (l === LINGUA) return;
  vibra(8);
  try {
    localStorage.setItem('ciba-lingua', l);
  } catch {
    /* senza archivio resta quella del dispositivo */
  }
  if (telefono) await nativo('lingua', { lingua: l }).catch(() => {});
  location.reload();
}
export const ScegliLingua = () => (
  <div className="pastiglie lingue-c" role="radiogroup" aria-label="Lingua">
    {LINGUE.map(l => (
      <button
        key={l.k}
        type="button"
        role="radio"
        lang={l.k}
        aria-checked={LINGUA === l.k}
        aria-pressed={LINGUA === l.k}
        onClick={() => void parla(l.k)}>
        {l.nome}
      </button>
    ))}
  </div>
);
