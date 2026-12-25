// I giorni in cui una cosa si segna da sola: gli stessi sette tasti per un pasto e per una bevanda.
import { useApp } from './stato.ts';
import { radiceRip } from '../../nucleo/ripete.ts';

const G: [number, string, string][] = [
  [1, 'L', 'lunedì'],
  [2, 'M', 'martedì'],
  [3, 'M', 'mercoledì'],
  [4, 'G', 'giovedì'],
  [5, 'V', 'venerdì'],
  [6, 'S', 'sabato'],
  [0, 'D', 'domenica'],
];
export const giorniDetti = (l: number[]) =>
  l.length === 7
    ? 'ogni giorno'
    : l.length === 5 && !l.includes(0) && !l.includes(6)
      ? 'dal lunedì al venerdì'
      : G.filter(g => l.includes(g[0]))
          .map(g => g[2])
          .join(', ');
export function SiSegna({ t, id }: { t: 'pasto' | 'sorso'; id: string }) {
  const a = useApp();
  const d = a.a.prendi('ripete', radiceRip(id))?.d;
  const l = d?.giorni ?? [];
  const tocca = (g: number) => void a.ripete(t, id, l.includes(g) ? l.filter(x => x !== g) : [...l, g]);
  return (
    <div className="si-segna">
      <span>
        <b>Si segna da solo</b>
        <small>{d ? `${giorniDetti(l)}, alle ${d.ora}` : 'Scegli i giorni, per le cose sempre uguali'}</small>
      </span>
      <div>
        {G.map(([g, x, nome]) => (
          <button key={g} type="button" aria-pressed={l.includes(g)} aria-label={nome} onClick={() => tocca(g)}>
            {x}
          </button>
        ))}
      </div>
    </div>
  );
}
