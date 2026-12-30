import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  ArrowUp,
  Camera,
  CookingPot,
  BookOpenText,
  Scale,
  ScanBarcode,
  ClipboardPaste,
  Copy,
  Image as Img,
  Lightbulb,
  Mic,
  Plus,
  MessageCircle,
  ReceiptText,
  X,
} from 'lucide-react';
import { cercaPasti, momentoDa, oraDi, giornoDi, soliti, sommaPasti } from '../../nucleo/calcoli.ts';
import { giorniFa } from '../../nucleo/band.ts';
import { avanzi } from '../../nucleo/ripete.ts';
import { sembraJson } from '../../nucleo/json.ts';
import { app, CHAT, useApp } from './stato.ts';
import { buttaFoto, prendiFoto, type FotoPresa } from './foto.ts';
import { copia, nativo, telefono, vibra } from './guscio.ts';
import { incollaSubito } from './json.tsx';
import type { Vai } from './main.tsx';
import { kcal } from './pezzi.tsx';

export const composizione = {
  scrivi: (_: string) => {},
  foto: (_: File[] | Blob[]) => {},
  scatta: () => {},
  fuoco: () => {},
};

/** L'altra strada, solo per questo messaggio. */
const Altrimenti = ({ chat, fai }: { chat: boolean; fai: () => void }) => (
  <button type="button" onClick={fai}>
    {chat ? <Sparkles size={16} /> : <MessageCircle size={16} />}
    <b>{chat ? 'Stima qui in Ciba' : 'Stima con la chat'}</b>
  </button>
);
/** Senza un provider non c'è nessuno che capisca un testo o una foto: al posto della casella ci sono solo le strade che funzionano. */
function SenzaModello({ giorno, apri }: { giorno: string; apri: Vai['apri'] }) {
  const a = useApp();
  useEffect(() => {
    const no = () =>
      app.di('Per testi e foto serve un provider API', {
        nome: 'Imposta',
        fai: () => apri({ tipo: 'imp', k: 'stima' }),
      });
    composizione.scrivi = composizione.foto = composizione.scatta = no;
    composizione.fuoco = () => {};
  }, []);
  const oggi = giornoDi(new Date());
  const mom = giorno === oggi ? momentoDa(oraDi(new Date())) : 'pranzo';
  const l = soliti(a.a, mom, giorno);
  const av = giorno === oggi ? avanzi(a.a, oggi) : [];
  return (
    <div className="componi senza">
      {(l.length > 0 || av.length > 0) && (
        <div className="pronti">
          {av.map(x => (
            <button key={x.id} className="avanzo" onClick={() => void app.mangiaAvanzo(x.id)}>
              <CookingPot size={16} />
              <b>{x.d.titolo}</b>
              <span>{x.d.porzioni === 1 ? 'l’ultima' : `ne restano ${x.d.porzioni}`}</span>
            </button>
          ))}
          {l.map(s => (
            <button
              key={s.r.id}
              onClick={() => void app.ripeti(s.r.d, giorno, giorno === oggi ? undefined : s.r.d.momento)}>
              <b>{s.r.d.titolo}</b>
              <span>{kcal(sommaPasti([s.r.d]).valori.energia_kcal)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="strade">
        {a.pref.chatQuale && (
          <button className="chat" onClick={() => a.apriChat()}>
            {CHAT[a.pref.chatQuale].nome}
          </button>
        )}
        <button
          className="principale"
          onClick={() => {
            vibra(8);
            void incollaSubito((testo, perche) => apri({ tipo: 'json', testo, perche }));
          }}>
          <ClipboardPaste size={19} />
          Incolla
        </button>
        <button aria-label="Codice a barre" onClick={() => apri({ tipo: 'barre', giorno })}>
          <ScanBarcode size={22} />
        </button>
        <button aria-label="Il tuo peso" onClick={() => apri({ tipo: 'peso' })}>
          <Scale size={21} />
        </button>
      </div>
    </div>
  );
}
export function Componi(p: { giorno: string; apri: Vai['apri'] }) {
  return useApp().conModello() ? <Casella {...p} /> : <SenzaModello {...p} />;
}
/** Una casella sola: pasti, peso, allenamento, correzioni, domande, foto e JSON passano tutti da qui. */
function Casella({ giorno, apri }: { giorno: string; apri: Vai['apri'] }) {
  const a = useApp();
  const [t, setT] = useState('');
  const [foto, setFoto] = useState<FotoPresa[]>([]);
  const [menu, setMenu] = useState(false);
  const [detta, setDetta] = useState(false);
  const [trascina, setTrascina] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null),
    scatto = useRef<HTMLInputElement>(null),
    galleria = useRef<HTMLInputElement>(null);
  const aggiungi = async (fs: Iterable<Blob>) => {
    for (const f of fs)
      if (f.type.startsWith('image/'))
        try {
          const x = await prendiFoto(f);
          setFoto(l => [...l, x]);
          if (app.avviso && !app.avviso.resta) {
            app.avviso = null;
            app.cambia();
          }
        } catch {
          app.di('Questa foto non si apre', undefined, 'errore');
        }
  };
  useEffect(() => {
    composizione.scrivi = s => {
      setT(s);
      area.current?.focus();
    };
    composizione.foto = f => void aggiungi(f as Blob[]);
    composizione.scatta = () => scatto.current?.click();
    composizione.fuoco = () => area.current?.focus();
  }, []);
  useLayoutEffect(() => {
    const e = area.current!;
    e.style.height = '0';
    e.style.height = `${Math.min(e.scrollHeight, 148)}px`;
  }, [t]);
  useEffect(() => {
    if (!menu) return;
    const c = () => setMenu(false);
    addEventListener('click', c);
    return () => removeEventListener('click', c);
  }, [menu]);
  const pieno = t.trim() || foto.length;
  // Con un provider già pronto la chat resta una scelta, messaggio per messaggio.
  const conChat = !!pieno && !!a.pref.chat && a.puoChiedere() && !sembraJson(t);
  const diSolito = a.viaChat('pasti');
  const manda = (dove?: 'app' | 'chat') => {
    if (!pieno) return;
    vibra(10);
    const x = t,
      f = foto;
    setT('');
    setFoto([]);
    if (matchMedia('(pointer: coarse)').matches) area.current?.blur();
    void app
      .manda(x, f, giorno, undefined, undefined, dove)
      .catch(e => app.di((e as Error).message, undefined, 'errore'));
  };
  const oggi = giornoDi(new Date());
  const mom = giorno === oggi ? momentoDa(oraDi(new Date())) : 'pranzo';
  const sol = soliti(a.a, mom, giorno);
  const ultimo = a.a
    .tutte('peso')
    .map(x => x.id)
    .sort()
    .at(-1);
  const pesaOra = !ultimo || giorniFa(ultimo) >= 7;
  const cerca = useDeferredValue(t);
  const trovati = useMemo(
    () => (cerca && !foto.length && cerca.length < 60 ? cercaPasti(a.a, cerca) : []),
    [cerca, foto.length, a.versione()],
  );
  return (
    <div
      className={`componi ${trascina ? 'trascina' : ''}`}
      onDragOver={e => {
        e.preventDefault();
        setTrascina(true);
      }}
      onDragLeave={() => setTrascina(false)}
      onDrop={e => {
        e.preventDefault();
        setTrascina(false);
        const f = [...e.dataTransfer.files];
        const j = f.find(x => /json|text/.test(x.type));
        if (j)
          void j
            .text()
            .then(x => app.importa(x))
            .catch(z => app.di((z as Error).message, undefined, 'errore'));
        else void aggiungi(f);
      }}>
      {!t && !foto.length && (
        <div className="pronti">
          <button
            className="incolla"
            onClick={() => {
              vibra(8);
              void incollaSubito((testo, perche) => apri({ tipo: 'json', testo, perche }));
            }}>
            <ClipboardPaste size={17} />
            <b>Incolla JSON</b>
          </button>
          {giorno === oggi &&
            avanzi(a.a, oggi).map(x => (
              <button key={x.id} className="avanzo" onClick={() => void app.mangiaAvanzo(x.id)}>
                <CookingPot size={16} />
                <b>{x.d.titolo}</b>
                <span>{x.d.porzioni === 1 ? 'l’ultima' : `ne restano ${x.d.porzioni}`}</span>
              </button>
            ))}
          {sol.map(s => (
            <button
              key={s.r.id}
              onClick={() => void app.ripeti(s.r.d, giorno, giorno === oggi ? undefined : s.r.d.momento)}>
              <b>{s.r.d.titolo}</b>
              <span>{kcal(sommaPasti([s.r.d]).valori.energia_kcal)}</span>
            </button>
          ))}
          {giorno === oggi && pesaOra && (
            <button onClick={() => apri({ tipo: 'peso' })}>
              <Scale size={16} />
              <b>Segna il peso</b>
            </button>
          )}
          <button
            onClick={() =>
              void app.manda('Che cosa mi conviene mangiare adesso, con quello che mi manca oggi?', [], giorno)
            }>
            <Lightbulb size={16} />
            <b>Che mangio adesso?</b>
          </button>
        </div>
      )}
      {(trovati.length > 0 || (conChat && !foto.length)) && (
        <div className="pronti trovati">
          {conChat && <Altrimenti chat={diSolito} fai={() => manda(diSolito ? 'app' : 'chat')} />}
          {trovati.map(r => (
            <button
              key={r.id}
              onClick={() => {
                setT('');
                area.current?.blur();
                void app.ripeti(r.d, giorno, giorno === oggi ? undefined : r.d.momento);
              }}>
              <b>{r.d.titolo}</b>
              <span>{kcal(sommaPasti([r.d]).valori.energia_kcal)}</span>
            </button>
          ))}
        </div>
      )}
      {foto.length > 0 && (
        <div className="pronti">
          {a.conSpesa() && (
            <button
              onClick={() => {
                const f = foto.map(x => x.intera),
                  x = t;
                setFoto([]);
                setT('');
                void app.scontrino(f, x);
                apri({ tipo: 'spesa' });
              }}>
              <ReceiptText size={16} />
              <b>È uno scontrino</b>
            </button>
          )}
          <button
            onClick={() => {
              const f = foto,
                x = t.trim();
              setFoto([]);
              setT('');
              void app.manda(x || 'È un menù: che cosa mi conviene prendere?', f, giorno);
            }}>
            <BookOpenText size={16} />
            <b>È un menù: che prendo?</b>
          </button>
          {conChat && <Altrimenti chat={diSolito} fai={() => manda(diSolito ? 'app' : 'chat')} />}
        </div>
      )}
      {foto.length > 0 && (
        <div className="allegati">
          {foto.map(f => (
            <span key={f.id}>
              <img src={f.url} alt="Foto da mandare" />
              <button
                aria-label="Togli la foto"
                onClick={() => {
                  setFoto(l => l.filter(x => x !== f));
                  URL.revokeObjectURL(f.url);
                  void buttaFoto([f.id]);
                }}>
                <X size={14} />
              </button>
            </span>
          ))}
        </div>
      )}
      {foto.length > 0 && a.a.tutte('pasto').filter(p => p.d.foto?.length).length < 5 && (
        <p className="consiglio-foto">
          Per la prossima foto: metti una forchetta accanto al piatto e scatta un po’ dall’alto. Aiuta a capire quanto è
          grande.
        </p>
      )}
      <form
        className="casella"
        onSubmit={e => {
          e.preventDefault();
          manda();
        }}>
        <button
          type="button"
          className="tondo"
          aria-label="Altri modi per aggiungere"
          aria-expanded={menu}
          onClick={e => {
            e.stopPropagation();
            if (app.avviso && !app.avviso.resta) {
              app.avviso = null;
              app.cambia();
            }
            setMenu(!menu);
          }}>
          <Plus size={22} className={menu ? 'gira' : ''} />
        </button>
        <textarea
          ref={area}
          id="casella"
          rows={1}
          value={t}
          enterKeyHint="send"
          placeholder={foto.length ? 'Aggiungi qualcosa, se vuoi' : 'Cosa hai mangiato?'}
          aria-label="Scrivi che cosa hai mangiato, oppure il peso, un allenamento o una domanda"
          onChange={e => setT(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              manda();
            }
          }}
          onPaste={e => {
            const f = [...e.clipboardData.files];
            if (f.length) {
              e.preventDefault();
              void aggiungi(f);
            }
          }}
        />
        {telefono && !pieno && (
          <button
            type="button"
            className={`tondo ${detta ? 'attivo' : ''}`}
            aria-label="Detta"
            onClick={async () => {
              setDetta(true);
              try {
                const x = await nativo<{ testo: string }>('detta');
                if (x.testo) setT(p => (p ? `${p} ` : '') + x.testo);
              } catch {
                app.di('La dettatura non è disponibile: usa il microfono della tastiera');
              }
              setDetta(false);
            }}>
            <Mic size={21} />
          </button>
        )}
        {pieno ? (
          <button className="tondo invia" aria-label="Manda">
            <ArrowUp size={22} strokeWidth={2.6} />
          </button>
        ) : (
          <button type="button" className="tondo invia" aria-label="Fotografa" onClick={() => scatto.current?.click()}>
            <Camera size={21} />
          </button>
        )}
      </form>
      {menu && (
        <div className="menu" role="menu">
          <button role="menuitem" onClick={() => galleria.current?.click()}>
            <Img size={19} />
            Foto dalla galleria
          </button>
          <button role="menuitem" onClick={() => apri({ tipo: 'barre', giorno })}>
            <ScanBarcode size={19} />
            <span>
              Codice a barre<small>I valori precisi della confezione</small>
            </span>
          </button>
          {app.puoChiedere() && (
            <button role="menuitem" onClick={() => apri({ tipo: 'barre', giorno, etichetta: true })}>
              <ReceiptText size={19} />
              <span>
                Etichetta<small>Fotografa la tabella dei valori</small>
              </span>
            </button>
          )}
          <button role="menuitem" onClick={() => apri({ tipo: 'peso' })}>
            <Scale size={19} />
            Il tuo peso
          </button>
          <button role="menuitem" onClick={() => apri({ tipo: 'json', testo: '', perche: '' })}>
            <ClipboardPaste size={19} />
            <span>
              Da un’altra chat<small>Incolla, controlla e aggiungi il JSON</small>
            </span>
          </button>
          <button
            role="menuitem"
            onClick={() =>
              void copia(app.prompt()).then(() => app.di('Prompt copiato: incollalo in una chat, poi torna col JSON'))
            }>
            <Copy size={19} />
            <span>
              Copia il prompt<small>Per far stimare un’altra chat</small>
            </span>
          </button>
        </div>
      )}
      <input
        ref={scatto}
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        onChange={e => {
          void aggiungi([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      <input
        ref={galleria}
        hidden
        type="file"
        accept="image/*"
        multiple
        onChange={e => {
          void aggiungi([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
