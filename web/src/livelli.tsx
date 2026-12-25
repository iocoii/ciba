// Quanto si vuole dire di sé per avere gli obiettivi: poco, di più, o i numeri già pronti. Uguale nel benvenuto e nelle Impostazioni.
import { useState } from 'react';
import { giornoDi, ultimoPeso } from '../../nucleo/calcoli.ts';
import { abitudini } from '../../nucleo/corpo.ts';
import { grassoBuono } from '../../nucleo/persona.ts';
import type { Profilo } from '../../nucleo/tipi.ts';
import { app } from './stato.ts';
import { vibra } from './guscio.ts';
import { n0 } from './pezzi.tsx';

type Metti = (x: Partial<Profilo>) => void;
const LIVELLI: { k: NonNullable<Profilo['livello']>; nome: string; dice: string }[] = [
  { k: 'rapido', nome: 'Veloce, consigliato', dice: 'Cinque cose su di te, un minuto' },
  { k: 'preciso', nome: 'Approfondito', dice: 'Anche lavoro, passi e sport' },
  { k: 'manuale', nome: 'A mano', dice: 'I numeri li ho già, miei o di chi mi segue' },
];
const Tasti = <T extends string>({
  nome,
  l,
  v,
  metti,
}: {
  nome: string;
  l: { k: T; nome: string; dice?: string }[];
  v?: T;
  metti: (k: T) => void;
}) => (
  <div className={`scelte ${l[0].dice ? 'lunghe' : ''}`} role="radiogroup" aria-label={nome}>
    {l.map(x => (
      <button
        key={x.k}
        type="button"
        role="radio"
        aria-checked={v === x.k}
        onClick={() => {
          vibra(5);
          metti(x.k);
        }}>
        <b>{x.nome}</b>
        {x.dice && <small>{x.dice}</small>}
      </button>
    ))}
  </div>
);
export const ScegliLivello = ({ p, metti }: { p: Profilo; metti: (k: NonNullable<Profilo['livello']>) => void }) => (
  <Tasti nome="Come vuoi gli obiettivi" l={LIVELLI} v={p.livello ?? 'rapido'} metti={metti} />
);

/** Un numero facoltativo: vuoto vuol dire «non lo so», e fuori dai limiti non si tiene. */
function Numero({
  id,
  nome,
  u,
  v,
  metti,
  da = 0,
  a = 1e6,
}: {
  id: string;
  nome: string;
  u: string;
  v?: number;
  metti: (n?: number) => void;
  da?: number;
  a?: number;
}) {
  const [t, setT] = useState(v == null ? '' : String(v).replace('.', ','));
  const n = Number(t.replace(',', '.'));
  const male = !!t && !(Number.isFinite(n) && n >= da && n <= a);
  return (
    <label>
      {nome}
      <span className="campo">
        <input
          id={`l-${id}`}
          inputMode="decimal"
          value={t}
          placeholder="–"
          aria-invalid={male}
          onChange={e => {
            const s = e.target.value.replace(/[^\d.,]/g, '').slice(0, 6);
            setT(s);
            const x = Number(s.replace(',', '.'));
            metti(s && Number.isFinite(x) && x >= da && x <= a ? x : undefined);
          }}
        />
        <small>{u}</small>
      </span>
      {male && <small className="male">{`Da ${n0(da)} a ${n0(a)}`}</small>}
    </label>
  );
}

/** Le domande in più. Ognuna cambia il risultato; quelle che non lo migliorano, come le circonferenze o la bilancia di casa, non ci sono. */
export function Approfondito({ p, peso, metti }: { p: Profilo; peso?: number; metti: Metti }) {
  const solito = abitudini(app.a, giornoDi(new Date()))?.passi;
  const [giro, setGiro] = useState(0);
  const kg = peso ?? ultimoPeso(app.a)?.kg;
  return (
    <div className="approfondito">
      <h2>Il tuo lavoro o lo studio</h2>
      <Tasti
        nome="Il tuo lavoro o lo studio"
        l={[
          { k: 'seduto' as const, nome: 'Seduto', dice: 'ufficio, studio, guida' },
          { k: 'piedi' as const, nome: 'In piedi', dice: 'negozio, cucina, corsia' },
          { k: 'fisico' as const, nome: 'Di fatica', dice: 'cantiere, campi, traslochi' },
          { k: 'nessuno' as const, nome: 'Nessuno', dice: 'adesso non lavoro' },
        ]}
        v={p.lavoro}
        metti={lavoro => metti({ lavoro })}
      />
      <div className="modulo">
        {p.lavoro && p.lavoro !== 'nessuno' && (
          <Numero
            id="ore"
            nome="Ore a settimana"
            u="h"
            v={p.lavoro_ore}
            da={1}
            a={84}
            metti={lavoro_ore => metti({ lavoro_ore })}
          />
        )}
        <Numero
          key={giro}
          id="passi"
          nome="Passi al giorno, senza lo sport"
          u=""
          v={p.passi_solito}
          da={200}
          a={40000}
          metti={passi_solito => metti({ passi_solito })}
        />
      </div>
      {solito ? (
        <button
          type="button"
          className="link"
          onClick={() => {
            metti({ passi_solito: Math.round(solito / 100) * 100 });
            setGiro(giro + 1);
          }}>
          {`Usa i passi della band: ${n0(solito)} al giorno`}
        </button>
      ) : (
        <p className="nota-g">Non li sai? Lascia vuoto: conto un’ora di cammino al giorno.</p>
      )}
      <h2>Lo sport</h2>
      <Tasti
        nome="Lo sport"
        l={[
          { k: 'nessuno' as const, nome: 'Nessuno' },
          { k: 'forza' as const, nome: 'Pesi' },
          { k: 'resistenza' as const, nome: 'Corsa, bici, nuoto' },
          { k: 'misto' as const, nome: 'Un po’ di tutto' },
        ]}
        v={p.sport}
        metti={sport => metti({ sport })}
      />
      {p.sport && p.sport !== 'nessuno' && (
        <div className="modulo una">
          <Numero
            id="sport"
            nome="Ore vere a settimana, senza gli spogliatoi"
            u="h"
            v={p.sport_ore}
            da={0.5}
            a={30}
            metti={sport_ore => metti({ sport_ore })}
          />
        </div>
      )}
      <details>
        <summary>Ho delle misure fatte da un professionista</summary>
        <div className="modulo">
          <Numero
            id="riposo"
            nome="Consumo a riposo, da calorimetria"
            u="kcal"
            v={p.riposo_kcal}
            da={700}
            a={4000}
            metti={riposo_kcal => metti({ riposo_kcal })}
          />
          <Numero
            id="grasso"
            nome="Grasso, da DXA o plicometria"
            u="%"
            v={p.grasso_misurato ? p.grasso_pct : undefined}
            da={3}
            a={65}
            metti={g => metti({ grasso_pct: g, grasso_misurato: g ? true : undefined })}
          />
        </div>
        <p className="nota-g">
          {p.grasso_misurato && kg && p.altezza_cm && grassoBuono(p, kg) == null
            ? 'Con questo peso e questa altezza quella percentuale non torna: la ignoro.'
            : 'La percentuale di una bilancia di casa non la chiedo: sbaglia di diversi chili, e peggiorerebbe il conto.'}
        </p>
      </details>
    </div>
  );
}

export const AMano = ({ p, metti }: { p: Profilo; metti: Metti }) => (
  <>
    <div className="modulo">
      <Numero
        id="energia"
        nome="Energia"
        u="kcal"
        v={p.energia_kcal}
        da={500}
        a={8000}
        metti={energia_kcal => metti({ energia_kcal })}
      />
      <Numero
        id="proteine"
        nome="Proteine"
        u="g"
        v={p.proteine_g}
        da={10}
        a={400}
        metti={proteine_g => metti({ proteine_g })}
      />
      <Numero
        id="carbo"
        nome="Carboidrati"
        u="g"
        v={p.carboidrati_g}
        da={10}
        a={1200}
        metti={carboidrati_g => metti({ carboidrati_g })}
      />
      <Numero id="grassi" nome="Grassi" u="g" v={p.grassi_g} da={10} a={400} metti={grassi_g => metti({ grassi_g })} />
    </div>
    <p className="nota-g">
      Restano questi finché non li cambi: né le pesate né i passi li spostano. Quello che lasci vuoto lo ricavo dal
      resto, se si può.
    </p>
  </>
);
