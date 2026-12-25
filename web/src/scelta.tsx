// Chi capisce i pasti, detto a chi non sa che cosa siano una chiave o un JSON. È l'unica scelta che non si può saltare: senza, Ciba non fa le stime.
import { Check, ClipboardPaste, KeyRound } from 'lucide-react';
import { nomeCervello } from '../../nucleo/cervelli.ts';
import { app, useApp } from './stato.ts';
import { copia, telefono, vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

export const haScelto = () => app.inChat() || app.pronti().length > 0;

export function SceltaModo({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  const chat = a.inChat();
  const pronti = a.pronti();
  const chiave = !chat && (a.pref.modo === 'chiave' || pronti.length > 0);
  const scegli = (modo: 'chat' | 'chiave') => {
    vibra(6);
    void a.preferenze({ modo });
  };
  return (
    <div className="modi" role="radiogroup" aria-label="Chi capisce i pasti">
      <article className={chiave ? 'si' : ''}>
        <button type="button" role="radio" aria-checked={chiave} onClick={() => scegli('chiave')}>
          <KeyRound size={22} />
          <span>
            <b>Fa tutto Ciba</b>
            <small>Scrivi il pasto e la stima arriva qui da sola.</small>
          </span>
          <i>{chiave && <Check size={16} strokeWidth={3} />}</i>
        </button>
        {chiave && (
          <div>
            <p>
              Serve una <b>chiave</b>: un codice che crei sul sito di un’intelligenza artificiale e incolli qui una
              volta sola. È come una password che le permette di lavorare per te. Di solito si paga a consumo; alcuni
              siti hanno una quota gratuita.
            </p>
            {pronti.length > 0 && (
              <p className="esito bene" role="status">
                Collegato: {pronti.map(nomeCervello).join(', ')}.
              </p>
            )}
            <button
              type="button"
              className={pronti.length ? 'secondario' : 'principale'}
              onClick={() => apri({ tipo: 'cervello', id: null })}>
              {pronti.length ? 'Aggiungine un’altra' : 'Collega una chiave'}
            </button>
          </div>
        )}
      </article>
      <article className={chat ? 'si' : ''}>
        <button type="button" role="radio" aria-checked={chat} onClick={() => scegli('chat')}>
          <ClipboardPaste size={22} />
          <span>
            <b>Uso ChatGPT o un’altra chat</b>
            <small>Nessuna chiave. Due tocchi in più per ogni pasto.</small>
          </span>
          <i>{chat && <Check size={16} strokeWidth={3} />}</i>
        </button>
        {chat && (
          <div>
            <ol className="tre-passi">
              <li>Scrivi il pasto qui, come sempre.</li>
              <li>
                {telefono
                  ? 'Ciba ti fa scegliere la tua chat e le passa il messaggio già pronto.'
                  : 'Ciba copia il messaggio già pronto: incollalo nella tua chat.'}
              </li>
              <li>Copia la risposta, torna qui e tocca «Incolla la risposta».</li>
            </ol>
            <p>
              La risposta è un blocco con parentesi e numeri, chiamato <b>JSON</b>. Non devi leggerlo: è una scheda
              compilata, scritta in un modo che Ciba capisce da sola. Copialo tutto.
            </p>
            <button
              type="button"
              className="secondario"
              onClick={() => void copia(a.prompt()).then(() => a.di('Istruzioni copiate: incollale in una chat'))}>
              Copia le istruzioni per la chat
            </button>
          </div>
        )}
      </article>
    </div>
  );
}
