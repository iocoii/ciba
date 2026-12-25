// Il consiglio di partenza, uguale nel benvenuto e nelle Impostazioni: un numero da cambiare, da dove viene e che cosa lo ha frenato.
import type { ReactNode } from 'react';
import { ArrowRight, HeartHandshake, Minus, Plus } from 'lucide-react';
import { giornoDi, spostaGiorno, dataDi } from '../../nucleo/calcoli.ts';
import { macroDi, pesoSano, RITMI, ritmoDa, type Freno, type Meta, type Piano } from '../../nucleo/piano.ts';
import { etaDi, magrezza, rifDi, senzaPiano } from '../../nucleo/persona.ts';
import { NUTRIENTI } from '../../nucleo/tipi.ts';
import type { Profilo } from '../../nucleo/tipi.ts';
import { dataMedia, n0, n1 } from './pezzi.tsx';
import { vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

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
const METE: { k: Meta; nome: string }[] = [
  { k: 'giu', nome: 'Dimagrire' },
  { k: 'fermo', nome: 'Restare così' },
  { k: 'su', nome: 'Mettere muscolo' },
];
export const ConChi = ({ apri }: { apri: Vai['apri'] }) => (
  <button type="button" className="riguardo piano" onClick={() => apri({ tipo: 'riguardo' })}>
    <HeartHandshake size={24} />
    <span>
      <b>Con chi puoi parlarne</b>
    </span>
    <ArrowRight size={18} />
  </button>
);
/** Che cosa si vuole, e quanto in fretta. Chi è già sotto il peso sano non trova «Dimagrire», e legge perché. */
export function Mete({
  p,
  peso,
  metti,
  apri,
}: {
  p: Profilo;
  peso?: number;
  metti: (ritmo_kg: number) => void;
  apri: Vai['apri'];
}) {
  if (senzaPiano(p, undefined, peso)) return null;
  const sotto = magrezza(p, peso) === 'sotto';
  const q = sotto && (p.ritmo_kg ?? 0) < 0 ? { ...p, ritmo_kg: 0 } : p;
  const sano = sotto ? pesoSano(p.altezza_cm!, etaDi(p)) : null;
  return (
    <>
      <div className="scelte" role="radiogroup" aria-label="Che cosa vuoi">
        {METE.filter(m => !sotto || m.k !== 'giu').map(m => (
          <button
            key={m.k}
            type="button"
            role="radio"
            aria-checked={metaDi(q) === m.k}
            onClick={() => {
              vibra(5);
              // Senza il peso si parte da una persona di 70 kg: appena c'è, si rifà il conto.
              metti(ritmoDa(peso ?? 70, RITMI[m.k][m.k === 'giu' ? 1 : 0].k));
            }}>
            <b>{m.nome}</b>
          </button>
        ))}
      </div>
      <Passo p={q} peso={peso} metti={metti} />
      {sano && (
        <div className="perche-no">
          <p>
            {`«Dimagrire» non c’è: alla tua altezza di solito vanno bene da ${sano[0]} a ${sano[1]} kg, e sei già sotto. Se senti di dover scendere ancora, parlane con qualcuno.`}
          </p>
          <ConChi apri={apri} />
        </div>
      )}
    </>
  );
}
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
  apri,
}: {
  x: Piano | null;
  p: Profilo;
  peso?: number;
  /** quelli scelti a mano, se diversi dal consiglio */ energia?: number;
  proteine?: number;
  metti: (v: { energia?: number; proteine?: number }) => void;
  apri: Vai['apri'];
}) {
  const no = senzaPiano(p, undefined, peso);
  if (no === 'grave')
    return (
      <div className="perche-no">
        <h3>Con questo peso serve un medico, prima di un’app</h3>
        <p>
          Per la tua altezza è un peso molto basso, e può essere pericoloso anche se ti senti bene. Per questo non ti
          propongo né di dimagrire né quanto mangiare: anche ricominciare a mangiare di più va fatto con un medico,
          perché farlo troppo in fretta può far male.
        </p>
        <p>Il diario funziona lo stesso, e puoi farlo vedere a chi ti segue.</p>
        <ConChi apri={apri} />
      </div>
    );
  if (no)
    return (
      <p className="detto-da">
        {no === 'minore'
          ? 'Sotto i 18 anni il fabbisogno cambia in fretta con la crescita e queste formule non valgono. Ciba tiene il diario senza darti un obiettivo di calorie.'
          : no === 'gravidanza'
            ? 'In gravidanza e in allattamento serve di più, e quanto lo decide chi ti segue. Ciba tiene il diario senza darti un obiettivo di calorie.'
            : 'Come hai chiesto, Ciba tiene il diario senza darti un obiettivo di calorie e senza proporti di dimagrire. Si cambia in Impostazioni, Su di te.'}
      </p>
    );
  if (!x)
    return (
      <p className="detto-da">
        Per proporti calorie, proteine, carboidrati e grassi mi manca ancora{' '}
        <b>
          {[
            !p.sesso && 'il sesso',
            !p.anno_nascita && 'l’anno di nascita',
            !p.altezza_cm && 'l’altezza',
            !peso && 'il peso',
          ]
            .filter(Boolean)
            .join(', ')}
        </b>
        . Senza, vedi quanto mangi e basta: va bene lo stesso.
      </p>
    );
  const e = energia ?? x.energia,
    q = proteine ?? x.proteine;
  const m = macroDi({ ...p, proteine_g: q }, e);
  const micro = NUTRIENTI.map(n => ({ ...n, r: rifDi(n.k, p) })).filter(n => n.r && n.k !== 'fibra_g');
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
      <dl className="resto-c">
        <div>
          <dt>Carboidrati</dt>
          <dd>{n0(m.carboidrati ?? 0)} g</dd>
        </div>
        <div>
          <dt>Grassi</dt>
          <dd>{n0(m.grassi ?? 0)} g</dd>
        </div>
        <div>
          <dt>Fibra</dt>
          <dd>{n0(m.fibra)} g</dd>
        </div>
        <div>
          <dt>Da bere</dt>
          <dd>{n1(x.acqua_ml / 1000)} l</dd>
        </div>
      </dl>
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
            Due volte su tre quello giusto sta fra <b>{n0(x.fra[0])}</b> e <b>{n0(x.fra[1])}</b>. Dopo un paio di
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
                {x.da === 'misurato'
                  ? 'misurato, come mi hai detto'
                  : x.da === 'magra'
                    ? 'dalla massa magra misurata'
                    : x.da === 'sport'
                      ? 'con la formula per chi fa sport'
                      : 'da peso, altezza, età e sesso'}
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
          Carboidrati e grassi si dividono quello che resta dopo le proteine: cambiando calorie o proteine si spostano
          da soli. I grassi saturi meglio tenerli sotto {n0(x.saturi)} g.
          {peso && x.pesoSano[0] <= peso && peso <= x.pesoSano[1] && x.ritmo < 0
            ? ' Sei già in un peso che alla tua altezza di solito va bene.'
            : ''}
        </p>
      </details>
      <details>
        <summary>Vitamine e minerali</summary>
        <dl>
          {micro.map(n => (
            <div key={n.k}>
              <dt>{n.nome}</dt>
              <dd>
                {n1(n.r!)} {n.u}
              </dd>
            </div>
          ))}
        </dl>
        <p>
          Sono i riferimenti per un adulto del tuo sesso e della tua età. Contano sulla media di più giorni, non su uno
          solo.
        </p>
      </details>
    </section>
  );
}
