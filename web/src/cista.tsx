// All'ora di pranzo e di cena: quanto resta, e quali dei suoi piatti ci stanno. Nessun modello, solo i suoi pasti.
import { tn } from '../../nucleo/lingua.ts';
import { X } from 'lucide-react';
import { ciSta } from '../../nucleo/abitudini.ts';
import { giornoDi } from '../../nucleo/calcoli.ts';
import { app, useApp } from './stato.ts';
import { kcal, n0 } from './pezzi.tsx';
import { vibra } from './guscio.ts';

export function CiStaInOggi() {
  const a = useApp();
  const oggi = giornoDi(new Date());
  if (a.pref.segnali === false) return null;
  const x = ciSta(a.a);
  if (!x || a.pref.ciStaVia === `${oggi} ${x.momento}` || a.invii.some(i => i.stato !== 'fermo')) return null;
  return (
    <article className="cista">
      <header>
        <b>
          A {tn(x.momento)} ci stanno circa {kcal(x.kcal)} kcal
          {x.proteine >= 15 ? ` e ${n0(x.proteine)} g di proteine` : ''}
        </b>
        <button
          className="tondo"
          aria-label="Non serve"
          onClick={() => void a.preferenze({ ciStaVia: `${oggi} ${x.momento}` })}>
          <X size={16} />
        </button>
      </header>
      {x.tuoi.length > 0 && (
        <>
          <p>Fra le cose che mangi già, ci {x.tuoi.length === 1 ? 'sta' : 'stanno'}:</p>
          {x.tuoi.map(t => (
            <button
              key={t.r.id}
              onClick={() => {
                vibra(8);
                void app.ripeti(t.r.d, oggi, x.momento);
              }}>
              <b>{t.r.d.titolo}</b>
              <small>
                {kcal(t.kcal)} kcal, {n0(t.proteine)} g prot
              </small>
            </button>
          ))}
        </>
      )}
    </article>
  );
}
