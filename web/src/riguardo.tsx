// L'avviso per chi mangia troppo poco, o spesso tantissimo, e la pagina che dice che cosa succede e a chi chiedere.
// Niente calorie in queste schermate: per chi sta male un numero basso può sembrare un traguardo.
import { useMemo } from 'react';
import { ArrowRight, Globe, HeartHandshake, Phone, Stethoscope } from 'lucide-react';
import { ALTRI_PAESI, CONTATTI, daDire, paeseDi, riguardo, type Riguardo } from '../../nucleo/riguardo.ts';
import { app, useApp } from './stato.ts';
import { Foglio } from './pezzi.tsx';
import { vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

export function useRiguardo() {
  const a = useApp();
  const v = a.versione();
  const ora = Math.floor(Date.now() / 6e5);
  return useMemo(() => daDire(a.a), [v, ora]);
}
const TITOLO: Record<Riguardo['tipo'], string> = {
  poco: 'Stai mangiando molto poco',
  tanto: 'Qualche giorno mangi molto più del solito',
  onde: 'Giorni quasi vuoti e giorni pienissimi',
  peso: 'Il tuo peso è molto basso',
};

export function CartaRiguardo({ r, apri }: { r: Riguardo; apri: Vai['apri'] }) {
  return (
    <button className="riguardo" onClick={() => apri({ tipo: 'riguardo' })}>
      <HeartHandshake size={24} />
      <span>
        <b>{TITOLO[r.tipo]}</b>
        <small>Leggi che cosa può succedere, e con chi puoi parlarne.</small>
      </span>
      <ArrowRight size={18} />
    </button>
  );
}

function Contatti() {
  const paese = paeseDi(navigator.languages ?? [navigator.language]);
  const c = paese ? CONTATTI[paese] : null;
  return (
    <div className="copie">
      {c?.chi.map(x => (
        <a
          key={x.nome}
          className="copia-riga"
          href={x.tel ? `tel:${x.tel.replace(/\s/g, '')}` : x.sito}
          {...(x.tel ? {} : { target: '_blank', rel: 'noreferrer' })}>
          {x.tel ? <Phone size={21} /> : <Globe size={21} />}
          <span>
            <b>{x.tel ? `${x.nome}, ${x.tel}` : x.nome}</b>
            <small>{x.dice}</small>
          </span>
        </a>
      ))}
      {c?.chi[0]?.tel && (
        <a className="copia-riga" href={c.chi[0].sito} target="_blank" rel="noreferrer">
          <Globe size={21} />
          <span>
            <b>Preferisci non telefonare?</b>
            <small>Sul sito trovi altri modi per chiedere aiuto</small>
          </span>
        </a>
      )}
      <a className="copia-riga" href={ALTRI_PAESI} target="_blank" rel="noreferrer">
        <Globe size={21} />
        <span>
          <b>{c ? 'Sei in un altro paese?' : 'Trova una linea d’ascolto'}</b>
          <small>Le linee d’ascolto, paese per paese</small>
        </span>
      </a>
      <div className="copia-riga">
        <Stethoscope size={21} />
        <span>
          <b>Il tuo medico</b>
          <small>Va bene anche dire solo: «Sono preoccupato per come mangio»</small>
        </span>
      </div>
    </div>
  );
}

export function FoglioRiguardo({ chiudi }: { chiudi: () => void }) {
  const a = useApp();
  // Il motivo resta quello di quando si è aperto, anche se intanto un giorno cambia. Dalle impostazioni si apre anche senza motivo.
  const r = useMemo(() => riguardo(a.a), []);
  const t = r?.tipo;
  const emergenza = CONTATTI[paeseDi(navigator.languages ?? [navigator.language]) ?? '']?.emergenza ?? '112';
  const basta = (id: string) => {
    vibra(6);
    void app.letto(id).then(chiudi);
  };
  return (
    <Foglio titolo={t ? TITOLO[t] : 'Se il cibo diventa un peso'} chiudi={chiudi} alto>
      <div className="testo-riguardo">
        {t === 'poco' && (
          <>
            <p>
              {`In ${r!.giorni.length} giorni dell’ultima settimana risulta meno di quello che il corpo consuma da fermo. Capita anche con una malattia, tanto stress o i soldi contati. Qualunque sia il motivo, non è una cosa da reggere da soli.`}
            </p>
            {r!.supposti && <p>Se in quei giorni manca qualcosa, segnalo e questo avviso sparisce.</p>}
            <h3>Se continua</h3>
            <p>
              Il corpo si mette a risparmiare. All’inizio arrivano freddo, stanchezza, sonno leggero, irritabilità e il
              pensiero fisso del cibo. Col tempo si perdono muscolo e forza, le ossa si indeboliscono, il ciclo può
              fermarsi, il cuore rallenta. Prima si ricomincia a mangiare abbastanza, più è facile tornare a stare bene.
            </p>
          </>
        )}
        {t === 'tanto' && (
          <>
            <p>
              Nelle ultime settimane ci sono giorni in cui hai mangiato molto più di quanto consumi. Può essere una
              festa, uno sport pesante, un periodo così: allora va bene.
            </p>
            <p>
              Conta un’altra cosa: ti capita di mangiare e sentire di non riuscire a fermarti? O di farlo di nascosto, e
              dopo stare male? Se è così, non è mancanza di volontà. È un problema conosciuto e si cura.
            </p>
            <h3>Se continua</h3>
            <p>
              Di solito pesa prima sulla testa: vergogna, umore basso, voglia di stare soli. Negli anni possono salire
              pressione, zuccheri e colesterolo. Saltare i pasti il giorno dopo per rimediare peggiora le cose, perché
              porta più fame e un’altra giornata uguale.
            </p>
          </>
        )}
        {t === 'onde' && (
          <>
            <p>
              Nelle ultime due settimane si alternano giorni in cui mangi pochissimo e giorni in cui mangi tantissimo.
              Spesso una cosa tira l’altra: dopo un digiuno il corpo chiede tutto insieme.
            </p>
            <h3>Se continua</h3>
            <p>
              Il giro si stringe da solo, e consuma energie, umore e sonno. Se per rimediare vomiti, usi lassativi o ti
              alleni fino a star male, il rischio per il cuore è serio. Mangiare a orari regolari è di solito il primo
              passo, e farlo con qualcuno che se ne intende è molto più facile.
            </p>
          </>
        )}
        {t === 'peso' && (
          <>
            <p>
              Per la tua altezza è un peso molto basso, oppure sta scendendo quando è già basso. A volte è una malattia,
              a volte è il rapporto col cibo. In tutti e due i casi va visto da un medico, anche se ti senti bene.
            </p>
            <p>Se il peso segnato è sbagliato, correggilo e questo avviso sparisce.</p>
            <h3>Se continua</h3>
            <p>
              Si perde muscolo, anche quello del cuore. Le ossa si indeboliscono, le difese calano, il ciclo può
              fermarsi, si ha sempre freddo e la testa gira attorno al cibo. Si può guarire, e prima si comincia meglio
              è. Non rimetterti a mangiare tanto tutto insieme: dopo un periodo di digiuno va fatto con un medico.
            </p>
          </>
        )}
        {!t && (
          <p>
            Contare quello che si mangia ad alcune persone fa male: diventa un pensiero fisso, un senso di colpa, una
            gara a scendere. Se ti sta succedendo, o hai già avuto un disturbo alimentare, puoi smettere di usare Ciba.
            Non perdi niente di importante.
          </p>
        )}
        <h3>Con chi parlarne</h3>
      </div>
      <Contatti />
      <div className="testo-riguardo">
        <p className="subito">
          Se svieni, hai dolore al petto o il cuore che batte in modo strano, vomiti spesso, o pensi di farti del male,
          non aspettare: chiama il <a href={`tel:${emergenza}`}>{emergenza}</a>.
        </p>
        <p className="nota-g">
          Non è una diagnosi: Ciba vede solo i pasti che segni. L’avviso nasce su questo dispositivo e non lo mandiamo a
          nessuno.
        </p>
      </div>
      {t && (
        <div className="fine-riguardo">
          <button className="principale" onClick={() => basta(`riguardo-${t}`)}>
            Ho letto
          </button>
          <button className="link" onClick={() => basta('riguardo-no')}>
            Sono già seguito, o non è il mio caso
          </button>
        </div>
      )}
    </Foglio>
  );
}
