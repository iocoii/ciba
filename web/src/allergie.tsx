// Le allergie: quelle comuni si toccano, le altre si scrivono. Servono ad avvisare e a dirlo a chi dà i consigli.
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ALLERGENI } from '../../nucleo/persona.ts';
import type { Profilo } from '../../nucleo/tipi.ts';
import { vibra } from './guscio.ts';

type Allergie = Pick<Profilo, 'allergie' | 'allergie_mie'>;
export function ScegliAllergie({ p, metti }: { p: Allergie; metti: (x: Allergie) => void }) {
  const [t, setT] = useState('');
  const note = p.allergie ?? [],
    mie = p.allergie_mie ?? [];
  const aggiungi = () => {
    const nuove = t
      .split(/[,;\n]+/)
      .map(x => x.trim())
      .filter(x => x.length > 1);
    if (!nuove.length) return;
    vibra(8);
    const comuni = nuove.flatMap(x => ALLERGENI.find(y => y.nome.toLowerCase() === x.toLowerCase())?.k ?? []);
    const altre = nuove.filter(
      x =>
        !ALLERGENI.some(y => y.nome.toLowerCase() === x.toLowerCase()) &&
        !mie.some(y => y.toLowerCase() === x.toLowerCase()),
    );
    metti({ allergie: [...new Set([...note, ...comuni])], allergie_mie: [...mie, ...altre] });
    setT('');
  };
  return (
    <>
      <div className="pastiglie">
        {ALLERGENI.map(x => {
          const si = note.includes(x.k);
          return (
            <button
              type="button"
              key={x.k}
              aria-pressed={si}
              onClick={() => {
                vibra(5);
                metti({ ...p, allergie: si ? note.filter(y => y !== x.k) : [...note, x.k] });
              }}>
              {x.nome}
            </button>
          );
        })}
        {mie.map(x => (
          <button
            type="button"
            key={x}
            aria-pressed
            aria-label={`Togli ${x}`}
            onClick={() => {
              vibra(5);
              metti({ ...p, allergie_mie: mie.filter(y => y !== x) });
            }}>
            {x}
            <X size={15} />
          </button>
        ))}
      </div>
      <div className="altra-a">
        <input
          id="altra-allergia"
          value={t}
          enterKeyHint="done"
          autoComplete="off"
          placeholder="Un’altra: fragole, sedano…"
          aria-label="Aggiungi un’allergia"
          onChange={e => setT(e.target.value)}
          onBlur={aggiungi}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              aggiungi();
            }
          }}
        />
        <button
          type="button"
          className="tondo"
          aria-label="Aggiungi"
          disabled={t.trim().length < 2}
          onPointerDown={e => e.preventDefault()}
          onClick={aggiungi}>
          <Plus size={20} />
        </button>
      </div>
    </>
  );
}
