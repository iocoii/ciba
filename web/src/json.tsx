import { tn } from '../../nucleo/lingua.ts';
import { useMemo, useState } from 'react';
import { ClipboardPaste, Copy, FileUp } from 'lucide-react';
import { leggi, trovaJson, type Azione, type VoceLetta } from '../../nucleo/json.ts';
import { giornoDi, dataDi } from '../../nucleo/calcoli.ts';
import { app, ePrompt } from './stato.ts';
import { promptScontrino } from '../../nucleo/prompt.ts';
import { copia, incolla } from './guscio.ts';
import { dataMedia, Foglio, kcal, maiusc, n0 } from './pezzi.tsx';

const tot = (vs: VoceLetta[], k: 'energia_kcal' | 'proteine_g') => {
  let s = 0,
    noti = 0;
  for (const v of vs) {
    const x = v.id ? (app.a.prendi('alimento', v.id)?.d.per100[k] ?? v.per100[k]) : v.per100[k];
    if (x != null) {
      s += (x * v.grammi) / 100;
      noti++;
    }
  }
  return noti ? s : null;
};

/** Un tocco solo: se negli appunti c'è un pasto entra subito, altrimenti si apre il foglio e dice perché. */
export async function incollaSubito(apri: (testo: string, perche: string) => void, spesa = false, perInvio?: string) {
  let t = '';
  try {
    t = (await incolla()).trim();
  } catch {
    return apri('', 'Incolla qui la risposta della chat.');
  }
  if (!t) return apri('', 'Gli appunti sono vuoti. Copia la risposta della chat e torna qui.');
  try {
    await app.importa(t, false, spesa, perInvio);
  } catch (e) {
    apri(t, (e as Error).message);
  }
}

/** Il JSON di un'altra chat: si vede che cosa c'è dentro prima di aggiungerlo. */
const euro = (x: number) => `${x.toFixed(2).replace('.', ',')} €`;
/** Una riga per ogni cosa che verrà salvata: se qualcosa c'è nel JSON ma non si vede qui, il tasto non saprebbe che c'è. */
function rigaDi(z: Azione, oggi: string): { nome: string; dice: string; v: string; s: string } | null {
  const q = (g: string, o: string) => (g === oggi ? `alle ${o}` : `${dataMedia(dataDi(g))} alle ${o}`);
  switch (z.tipo) {
    case 'pasto':
      return null;
    case 'bere':
      return {
        nome: z.nome,
        dice: q(z.giorno, z.ora),
        v: z.ml ? `${n0(z.ml)} ml` : 'da stimare',
        s: z.caffeina_mg != null ? `${n0(z.caffeina_mg)} mg caffeina` : '',
      };
    case 'peso':
      return { nome: 'Peso', dice: '', v: `${String(z.kg).replace('.', ',')} kg`, s: '' };
    case 'attivita':
      return {
        nome: z.nome,
        dice: `alle ${z.ora}`,
        v: z.minuti ? `${n0(z.minuti)} min` : '–',
        s: z.kcal ? `${n0(z.kcal)} kcal` : '',
      };
    case 'comprato':
      return {
        nome: z.nome,
        dice: z.prezzo ? (z.grammi ? `${n0(z.grammi)} g` : 'una confezione') : '',
        v: z.prezzo ? euro(z.prezzo) : z.grammi ? `${n0(z.grammi)} g` : '',
        s: '',
      };
    case 'margine':
      return { nome: 'Margine sul consumo', dice: z.perche ?? '', v: `${n0(z.min)}–${n0(z.max)}`, s: 'kcal' };
    case 'da_comprare':
      return { nome: 'Una lista della spesa', dice: '', v: n0(z.cose.length), s: 'cose' };
    case 'finito':
      return { nome: z.nome, dice: '', v: 'finito', s: '' };
    case 'ricorda':
      return { nome: z.testo, dice: 'da ricordare', v: '', s: '' };
    case 'giorno_completo':
      return {
        nome: 'Giorno completo',
        dice: z.giorno === oggi ? 'oggi' : dataMedia(dataDi(z.giorno)),
        v: z.completo ? 'sì' : 'no',
        s: '',
      };
    case 'obiettivo':
      return {
        nome: 'Obiettivo',
        dice: '',
        v: z.valori.energia_kcal
          ? `${n0(z.valori.energia_kcal)} kcal`
          : z.valori.proteine_g
            ? `${n0(z.valori.proteine_g)} g prot`
            : 'cambia',
        s: '',
      };
    case 'correggi':
    case 'correggi_bere':
      return { nome: 'Correzione', dice: 'di una cosa già segnata', v: '', s: '' };
    case 'elimina':
      return { nome: 'Un pasto da togliere', dice: '', v: '', s: '' };
  }
}
export function FoglioJson({
  iniziale,
  perche,
  chiudi,
  spesa,
  perInvio,
}: {
  iniziale: string;
  perche: string;
  chiudi: () => void;
  spesa?: boolean;
  /** il messaggio a cui risponde, se si sa */ perInvio?: string;
}) {
  const [t, setT] = useState(iniziale);
  const oggi = giornoDi(new Date());
  const { pasti, resto, errore } = useMemo(() => {
    if (!t.trim()) return { pasti: [], resto: [], errore: '' };
    if (ePrompt(t))
      return {
        pasti: [],
        resto: [],
        errore: 'Questo è ancora il prompt: incollalo in una chat, poi copia la sua risposta.',
      };
    try {
      const l = leggi(trovaJson(t), new Date(), spesa);
      const p = l.azioni.flatMap(z => (z.tipo === 'pasto' ? [z.pasto] : []));
      const r = l.azioni.flatMap(z => rigaDi(z, oggi) ?? []);
      return { pasti: p, resto: r, errore: '' };
    } catch (e) {
      return { pasti: [], resto: [], errore: (e as Error).message };
    }
  }, [t]);
  const aggiungi = () =>
    void app
      .importa(t, false, spesa, perInvio)
      .then(chiudi)
      .catch(e => app.di((e as Error).message, undefined, 'errore'));
  const n = pasti.length + resto.length;
  return (
    <Foglio titolo={spesa ? 'La spesa da un’altra app' : 'Da un’altra chat'} chiudi={chiudi} alto>
      <ol className="passi-json">
        <li>
          <span>Copia il prompt e incollalo in ChatGPT, Gemini o dove vuoi. Basta una volta per chat.</span>
          <button
            className="secondario"
            onClick={() => void copia(spesa ? promptScontrino() : app.prompt()).then(() => app.di('Prompt copiato'))}>
            <Copy size={18} />
            Copia il prompt
          </button>
        </li>
        <li>
          <span>
            {spesa ? 'Manda lì la foto dello scontrino' : 'Scrivi o fotografa il pasto lì'}, poi copia la risposta e
            incollala qui. Va bene anche tutto il messaggio.
          </span>
          <textarea
            id="json"
            rows={pasti.length + resto.length ? 3 : 6}
            value={t}
            onChange={e => setT(e.target.value)}
            placeholder={spesa ? '{"ciba":2,"comprato":[…]}' : '{"ciba":2,"pasti":[…]}'}
            spellCheck={false}
            autoCapitalize="off"
            aria-label={spesa ? 'JSON della spesa' : 'JSON del pasto'}
          />
        </li>
      </ol>
      {(errore || (!t.trim() && perche)) && (
        <p className="detto-da" role="status">
          {errore || perche}
        </p>
      )}
      {pasti.map((p, i) => (
        <div className="anteprima" key={i}>
          <span className="testo">
            <b>{p.titolo}</b>
            <small>
              {maiusc(tn(p.momento))}, {p.giorno === oggi ? 'oggi' : dataMedia(dataDi(p.giorno))} alle {p.ora}
            </small>
            <small>{p.voci.map(v => `${n0(v.grammi)} g ${v.nome.split(',')[0].toLowerCase()}`).join(', ')}</small>
          </span>
          <span className="num">
            <b>{kcal(tot(p.voci, 'energia_kcal'))}</b>
            {p.margine && (
              <small>
                {kcal(p.margine.min)}–{kcal(p.margine.max)}
              </small>
            )}
            <small>
              {tot(p.voci, 'proteine_g') == null ? 'da stimare' : `${n0(tot(p.voci, 'proteine_g'))} g prot`}
            </small>
          </span>
        </div>
      ))}
      {resto.map((x, i) => (
        <div className="anteprima" key={`r${i}`}>
          <span className="testo">
            <b>{x.nome}</b>
            {x.dice && <small>{x.dice}</small>}
          </span>
          <span className="num">
            <b>{x.v}</b>
            {x.s && <small>{x.s}</small>}
          </span>
        </div>
      ))}
      <div className="fila fine-json">
        <button
          className="secondario"
          onClick={() =>
            void incolla()
              .then(setT)
              .catch(() => app.di('Tieni premuto nel riquadro e scegli Incolla'))
          }>
          <ClipboardPaste size={18} />
          Incolla
        </button>
        <label className="secondario">
          <FileUp size={18} />
          File
          <input
            hidden
            type="file"
            accept="application/json,.json,text/plain"
            onChange={e => {
              void e.target.files?.[0]?.text().then(setT);
              e.target.value = '';
            }}
          />
        </label>
        <button className="principale" disabled={!n} onClick={aggiungi}>
          {n > 1 ? `Aggiungi ${n}` : 'Aggiungi'}
        </button>
      </div>
    </Foglio>
  );
}
