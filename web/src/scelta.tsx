// Chi stima i pasti. Due strade che si possono usare insieme: un provider API, e una chat come ChatGPT con copia e incolla. Alla prima apertura ne serve almeno una.
import { useState } from 'react';
import { Check, ClipboardPaste, KeyRound } from 'lucide-react';
import { nomeCervello } from '../../nucleo/cervelli.ts';
import { app, useApp } from './stato.ts';
import { copia, telefono, vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

export const haScelto = () => !!app.pref.chat || app.pronti().length > 0;

/** Come funziona il giro con la chat, detto a chi non sa che cosa sia un JSON. */
export function SpiegaChat() {
  const a = useApp();
  return (
    <>
      <ol className="tre-passi">
        <li>Scrivi il pasto qui, come sempre.</li>
        <li>
          {telefono
            ? 'Ciba ti fa scegliere la chat e le passa il messaggio già pronto.'
            : 'Ciba copia il messaggio già pronto: incollalo nella chat.'}
        </li>
        <li>Copia la risposta, torna qui e tocca «Incolla la risposta».</li>
      </ol>
      <p>
        La risposta è un blocco con parentesi e numeri, chiamato <b>JSON</b>. Non devi leggerlo: è una scheda già
        compilata, con cibi, calorie e margine d’errore, scritta in un modo che Ciba capisce da sola. Copialo tutto.
      </p>
      <button
        type="button"
        className="secondario"
        onClick={() => void copia(a.prompt()).then(() => a.di('Istruzioni copiate: incollale in una chat'))}>
        Copia le istruzioni per la chat
      </button>
    </>
  );
}

export function SceltaStima({ apri }: { apri: Vai['apri'] }) {
  const a = useApp();
  const pronti = a.pronti();
  const chat = !!a.pref.chat;
  const [vedi, setVedi] = useState<'api' | null>(null);
  const api = vedi === 'api' || pronti.length > 0;
  return (
    <div className="modi">
      <article className={pronti.length ? 'si' : ''}>
        <button
          type="button"
          aria-expanded={api}
          onClick={() => {
            vibra(6);
            setVedi(vedi ? null : 'api');
          }}>
          <KeyRound size={22} />
          <span>
            <b>Imposta un provider API</b>
            <small>OpenAI, Gemini, Anthropic e altri. La stima arriva direttamente qui.</small>
          </span>
          <i>{pronti.length > 0 && <Check size={16} strokeWidth={3} />}</i>
        </button>
        {api && (
          <div>
            <p>
              Un provider è chi fa funzionare l’intelligenza artificiale. Ti dà una <b>chiave API</b>: un codice che
              crei sul suo sito e incolli qui una volta sola, come una password. Di solito si paga a consumo; alcuni
              hanno una quota gratuita.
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
              {pronti.length ? 'Aggiungine un altro' : 'Scegli il provider'}
            </button>
          </div>
        )}
      </article>
      <article className={chat ? 'si' : ''}>
        <button
          type="button"
          role="checkbox"
          aria-checked={chat}
          onClick={() => {
            vibra(6);
            void a.preferenze({ chat: !chat });
          }}>
          <ClipboardPaste size={22} />
          <span>
            <b>Usa ChatGPT o un’altra chat</b>
            <small>Senza chiave, con copia e incolla. Va bene anche insieme a un provider, quando vuoi tu.</small>
          </span>
          <i>{chat && <Check size={16} strokeWidth={3} />}</i>
        </button>
        {chat && (
          <div>
            <SpiegaChat />
          </div>
        )}
      </article>
    </div>
  );
}
