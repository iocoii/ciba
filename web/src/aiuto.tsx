// Come si parla con chi fa Ciba: un problema, un'idea, un grazie. Si apre GitHub con il modulo già cominciato, e si vede tutto prima di mandarlo.
import { Bug, Heart, Lightbulb, MessagesSquare } from 'lucide-react';
import { LINGUA } from '../../nucleo/lingua.ts';
import { telefono } from './guscio.ts';
import { soloWeb } from './vetrina.ts';

export const REPO = import.meta.env.VITE_REPO as string;
const DONAZIONI = import.meta.env.VITE_DONAZIONI as string;
/** Solo quello che serve a capire un problema: niente pasti, niente nomi, niente chiavi. */
const dove = () => {
  const u = navigator.userAgent;
  const su = /Android (\d+)/.exec(u) ?? /(iPhone OS \d+|Mac OS X|Windows|Linux)/.exec(u);
  return `${telefono ? 'app Android' : soloWeb ? 'browser' : 'computer'}, ${su?.[0] ?? '?'}, ${LINGUA}`;
};
const modulo = (quale: 'problema' | 'idea') =>
  `https://github.com/${REPO}/issues/new?${new URLSearchParams({
    template: `${quale}.yml`,
    ...(quale === 'problema' ? { versione: import.meta.env.VITE_VERSIONE as string, dove: dove() } : {}),
  })}`;

export function Aiuto() {
  const Voce = ({ I, t, s, url }: { I: typeof Bug; t: string; s: string; url: string }) => (
    <a className="copia-riga" href={url} target="_blank" rel="noreferrer">
      <I size={21} />
      <span>
        <b>{t}</b>
        <small>{s}</small>
      </span>
    </a>
  );
  return (
    <>
      <div className="copie">
        <Voce I={Bug} t="Segnala un problema" s="Qualcosa non va, o un numero non torna" url={modulo('problema')} />
        <Voce I={Lightbulb} t="Proponi un’idea" s="Una funzione che ti manca" url={modulo('idea')} />
        <Voce
          I={MessagesSquare}
          t="Dì che cosa ne pensi"
          s="Che cosa ti piace e che cosa ti dà fastidio"
          url={`https://github.com/${REPO}/discussions`}
        />
        {DONAZIONI && (
          <Voce
            I={Heart}
            t="Offri qualcosa"
            s="Ciba è gratis e senza pubblicità. Se ti è utile, aiuta così"
            url={DONAZIONI}
          />
        )}
      </div>
      <p className="nota-g">
        Si apre GitHub, dove serve un account gratuito. Nel modulo ci sono già versione e tipo di dispositivo: li vedi e
        li cambi prima di mandare. Dal diario non parte niente.
      </p>
      <p className="nota-g">
        Ciba {import.meta.env.VITE_VERSIONE}. È gratuita e il codice è aperto:{' '}
        <a href={`https://github.com/${REPO}`} target="_blank" rel="noreferrer">
          github.com/{REPO}
        </a>
      </p>
    </>
  );
}
