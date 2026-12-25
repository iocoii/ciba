// Il consiglio di partenza, uguale nel benvenuto e nelle Impostazioni: un numero da cambiare, da dove viene e che cosa lo ha frenato.
import type { ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { giornoDi, spostaGiorno, dataDi } from '../../nucleo/calcoli.ts';
import { RITMI, ritmoDa, senzaPiano, type Freno, type Meta, type Piano } from '../../nucleo/piano.ts';
import type { Profilo } from '../../nucleo/tipi.ts';
import { dataMedia, n0 } from './pezzi.tsx';
import { vibra } from './guscio.ts';

const kg = (x: number) => `${String(Math.abs(x)).replace('.', ',')} kg`;
const FRENI: Record<Freno, (p: Piano) => ReactNode> = {
  minore: () => null,
  gravidanza: () => null,
  sottopeso: p =>
    `Per la tua altezza sei già sotto il peso che di solito va bene (da ${p.pesoSano[0]} a ${p.pesoSano[1]} kg), quindi non ti propongo di scendere: il numero è per restare così.`,
  riposo: p =>
    `A quel passo mangeresti meno di quanto il corpo spende da fermo. L’ho rallentato a ${kg(p.ritmo)} a settimana.`,
  quarto: p => `A quel passo dovresti tagliare più di un quarto. L’ho rallentato a ${kg(p.ritmo)} a settimana.`,
  sopra: p => `Più in fretta di così si mette soprattutto grasso. L’ho rallentato a ${kg(p.ritmo)} a settimana.`,
  'meta-bassa': p =>
    `La meta è sotto il peso che di solito va bene alla tua altezza, da ${p.pesoSano[0]} kg in su. Parlane con chi ti segue.`,
};
/** Dimagrire, restare, crescere; poi quanto in fretta, in rapporto al proprio peso. */
export const metaDi = (p: Profilo): Meta => ((p.ritmo_kg ?? 0) < 0 ? 'giu' : (p.ritmo_kg ?? 0) > 0 ? 'su' : 'fermo');
export function Passo({ p, peso, metti }: { p: Profilo; peso?: number; metti: (r: number) => void }) {
  const m = metaDi(p);
  const l = RITMI[m];
  if (l.length < 2 || !peso) return null;
  const r = p.ritmo_kg ?? 0;
  const qui = l.reduce((b, x) => (Math.abs(ritmoDa(peso, x.k) - r) < Math.abs(ritmoDa(peso, b.k) - r) ? x : b));
  return (
    <div className="scelte" role="radiogroup" aria-label="Quanto in fretta">
      {l.map(x => (
        <button
          key={x.nome}
          type="button"
          role="radio"
          aria-checked={x === qui}
          onClick={() => {
            vibra(5);
            metti(ritmoDa(peso, x.k));
          }}>
          <b>{x.nome}</b>
          <small>{kg(ritmoDa(peso, x.k))} a settimana</small>
        </button>
      ))}
    </div>
  );
}

export function Consiglio({
  x,
  p,
  peso,
  energia,
  proteine,
  metti,
}: {
  x: Piano | null;
  p: Profilo;
  peso?: number;
  /** quelli scelti a mano, se diversi dal consiglio */ energia?: number;
  proteine?: number;
  metti: (v: { energia?: number; proteine?: number }) => void;
}) {
  const no = senzaPiano(p);
  if (no)
    return (
      <p className="detto-da">
        {no === 'minore'
          ? 'Sotto i 18 anni il fabbisogno cambia in fretta con la crescita e queste formule non valgono. Ciba tiene il diario senza darti un obiettivo di calorie.'
          : 'In gravidanza e in allattamento serve di più, e quanto lo decide chi ti segue. Ciba tiene il diario senza darti un obiettivo di calorie.'}
      </p>
    );
  if (!x)
    return (
      <p className="detto-da">
        Con sesso, anno, altezza e peso ti propongo un numero. Senza, vedi quanto mangi e basta: va bene lo stesso.
      </p>
    );
  const e = energia ?? x.energia,
    q = proteine ?? x.proteine;
  const conta = (nome: string, u: string, v: number, d: number, set: (n: number) => void) => (
    <div className="conta-c">
      <button type="button" aria-label={`Meno ${nome}`} onClick={() => (vibra(4), set(Math.max(d, v - d)))}>
        <Minus size={20} />
      </button>
      <span>
        <b>{n0(v)}</b> {u}
        <small>{nome}</small>
      </span>
      <button type="button" aria-label={`Più ${nome}`} onClick={() => (vibra(4), set(v + d))}>
        <Plus size={20} />
      </button>
    </div>
  );
  const quando = x.settimane && x.settimane <= 156 ? spostaGiorno(giornoDi(new Date()), x.settimane * 7) : null;
  const mia = energia != null && Math.abs(energia - x.energia) >= 50;
  return (
    <section className="avvio-c" aria-label="Il consiglio per partire">
      <p className="tag">Un consiglio per partire</p>
      {conta('al giorno', 'kcal', e, 50, n => metti({ energia: n, proteine }))}
      {conta('di proteine', 'g', q, 5, n => metti({ energia, proteine: n }))}
      <p>
        {mia ? (
          <>
            Hai scelto tu. Il mio conto dava {n0(x.energia)} kcal.{' '}
            <button type="button" className="link" onClick={() => metti({})}>
              Torna al consiglio
            </button>
          </>
        ) : (
          <>
            Quello giusto per te sta probabilmente fra <b>{n0(x.fra[0])}</b> e <b>{n0(x.fra[1])}</b>. Dopo un paio di
            settimane, con qualche pesata, il numero lo correggono i tuoi dati.
          </>
        )}
      </p>
      {x.freni.map(f => (
        <p key={f} className="freno">
          {FRENI[f](x)}
        </p>
      ))}
      {quando && !mia && (
        <p>
          A questo passo arrivi a {kg(p.peso_meta!)} verso{' '}
          <b>{dataMedia(dataDi(quando)).replace(/^\d+\.? (?:de )?/, '')}</b> {quando.slice(0, 4)}.
        </p>
      )}
      <details>
        <summary>Come ci sono arrivato</summary>
        <dl>
          <div>
            <dt>
              Da fermo
              <small>
                {x.da === 'magra' ? 'dalla massa magra, visto che sai il grasso' : 'da peso, altezza, età e sesso'}
              </small>
            </dt>
            <dd>{n0(x.riposo)}</dd>
          </div>
          <div>
            <dt>
              Con la giornata che fai<small>per quanto ti muovi di solito</small>
            </dt>
            <dd>{n0(x.consumo)}</dd>
          </div>
          <div>
            <dt>
              {x.ritmo
                ? `Per ${x.ritmo < 0 ? 'scendere' : 'salire'} di ${kg(x.ritmo)} a settimana`
                : 'Per restare così'}
            </dt>
            <dd>{x.ritmo ? `${x.energia > x.consumo ? '+' : '−'}${n0(Math.abs(x.energia - x.consumo))}` : '0'}</dd>
          </div>
        </dl>
        <p>
          Il resto si riempie da sé: circa {n0(x.carboidrati)} g di carboidrati, {n0(x.grassi)} g di grassi,{' '}
          {n0(x.fibra)} g di fibra, {String(x.acqua_ml / 1000).replace('.', ',')} litri da bere.
          {peso && x.pesoSano[0] <= peso && peso <= x.pesoSano[1] && x.ritmo < 0
            ? ' Sei già in un peso che alla tua altezza di solito va bene.'
            : ''}
        </p>
      </details>
    </section>
  );
}
