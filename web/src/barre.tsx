// Il codice a barre: si inquadra, si legge da solo, e i valori sono quelli della confezione.
import { useEffect, useRef, useState } from 'react';
import { Camera, Minus, Plus, ScanBarcode } from 'lucide-react';
import { controllo, daOpenFoodFacts, leggiImmagine, urlProdotto, type Prodotto } from '../../nucleo/ean.ts';
import { slug } from '../../nucleo/applica.ts';
import type { Nutriente, Valori } from '../../nucleo/tipi.ts';
import { alimentiUsati, nonTorna, valoreVoce } from '../../nucleo/calcoli.ts';
import { allergieIn } from '../../nucleo/persona.ts';
import { app, useApp } from './stato.ts';
import { nativo, rete, telefono, vibra } from './guscio.ts';
import { Foglio, kcal, n0, n1 } from './pezzi.tsx';

interface Lettore {
  detect(x: ImageBitmapSource): Promise<{ rawValue: string }[]>;
}
function Mirino({ letto }: { letto: (c: string) => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const [no, setNo] = useState('');
  const fatto = useRef(false);
  useEffect(() => {
    let via = false,
      flusso: MediaStream | undefined,
      ultimo = '',
      t = 0;
    const tela = document.createElement('canvas');
    const B = (window as { BarcodeDetector?: new (o: object) => Lettore }).BarcodeDetector;
    let nat: Lettore | null = null;
    try {
      if (B) nat = new B({ formats: ['ean_13', 'ean_8', 'upc_a'] });
    } catch {
      nat = null;
    }
    const guarda = async () => {
      if (via) return;
      const e = v.current;
      if (e && e.videoWidth) {
        let c: string | null = null;
        if (nat)
          try {
            c = (await nat.detect(e))[0]?.rawValue ?? null;
          } catch {
            nat = null;
          }
        if (!c) {
          const w = Math.min(1280, e.videoWidth),
            h = Math.round((e.videoHeight * w) / e.videoWidth);
          tela.width = w;
          tela.height = h;
          const g = tela.getContext('2d', { willReadFrequently: true })!;
          g.drawImage(e, 0, 0, w, h);
          c = leggiImmagine(g.getImageData(0, 0, w, h).data, w, h);
        }
        // Due letture uguali di fila: una sola può essere un riflesso.
        if (c && c === ultimo && controllo(c) && !fatto.current) {
          fatto.current = true;
          vibra(20);
          letto(c);
          return;
        }
        if (c) ultimo = c;
      }
      t = window.setTimeout(() => void guarda(), 90);
    };
    void (async () => {
      try {
        if (telefono) await nativo('permessoCamera');
        flusso = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (via) {
          flusso.getTracks().forEach(x => x.stop());
          return;
        }
        if (v.current) {
          v.current.srcObject = flusso;
          await v.current.play();
        }
        void guarda();
      } catch {
        if (!via) setNo('La fotocamera non è disponibile: scrivi il numero sotto le barre.');
      }
    })();
    return () => {
      via = true;
      clearTimeout(t);
      flusso?.getTracks().forEach(x => x.stop());
    };
  }, []);
  return no ? (
    <p className="detto-da">{no}</p>
  ) : (
    <div className="mirino">
      <video ref={v} playsInline muted />
      <i />
      <span>Inquadra le barre</span>
    </div>
  );
}

const DA_VEDERE: [Nutriente, string, string][] = [
  ['energia_kcal', 'Energia', 'kcal'],
  ['grassi_g', 'Grassi', 'g'],
  ['saturi_g', 'di cui saturi', 'g'],
  ['carboidrati_g', 'Carboidrati', 'g'],
  ['zuccheri_g', 'di cui zuccheri', 'g'],
  ['fibra_g', 'Fibre', 'g'],
  ['proteine_g', 'Proteine', 'g'],
  ['sodio_mg', 'Sale', 'g'],
];
/** La tabella come sta sulla confezione, nello stesso ordine e col sale al posto del sodio: si controlla a colpo d'occhio e si corregge lì. */
function Tabella({ per100, metti }: { per100: Valori; metti: (v: Valori) => void }) {
  const testo = (k: Nutriente) => {
    const x = per100[k];
    return x == null ? '' : String(Math.round((k === 'sodio_mg' ? x / 400 : x) * 100) / 100).replace('.', ',');
  };
  return (
    <div className="etichetta">
      <p>
        Per 100 g <small>come sulla confezione: tocca un numero per correggerlo</small>
      </p>
      {DA_VEDERE.map(([k, nome, u]) => (
        <label key={k} className={/^di cui/.test(nome) ? 'dentro-di' : ''}>
          <span>{nome}</span>
          <input
            inputMode="decimal"
            key={testo(k)}
            defaultValue={testo(k)}
            placeholder="–"
            aria-label={`${nome}, ${u} per 100 grammi`}
            onFocus={e => e.target.select()}
            onBlur={e => {
              const t = e.target.value.trim().replace(',', '.');
              const x = Number(t);
              const { [k]: _, ...resto } = per100;
              if (!t) metti(resto);
              else if (Number.isFinite(x) && x >= 0)
                metti({ ...per100, [k]: k === 'sodio_mg' ? Math.round(x * 400) : x });
            }}
          />
          <small>{u}</small>
        </label>
      ))}
    </div>
  );
}

/** `etichetta`: si parte dalla foto della tabella, senza codice a barre. */
export function FoglioBarre({
  giorno,
  chiudi,
  etichetta: subito,
}: {
  giorno: string;
  chiudi: () => void;
  etichetta?: boolean;
}) {
  const a = useApp();
  const [codice, setCodice] = useState('');
  const [scritto, setScritto] = useState('');
  const [stato, setStato] = useState<'cerca' | 'niente' | 'rete' | 'legge' | null>(null);
  const [p, setP] = useState<(Prodotto & { id: string }) | null>(null);
  const [g, setG] = useState(100);
  const trova = async (c: string) => {
    setCodice(c);
    setStato('cerca');
    const noto = alimentiUsati(a.a).find(x => x.d.codice === c);
    if (noto) {
      setP({ id: noto.id, d: noto.d, porzione: noto.porzione, confezione: null });
      setG(noto.porzione ?? 100);
      setStato(null);
      return;
    }
    try {
      const r = await rete({
        url: urlProdotto(c),
        metodo: 'GET',
        intestazioni: telefono ? { 'user-agent': 'Ciba/2.0 (Android)' } : {},
        scadenza: 15_000,
      });
      const x = r.stato === 200 ? daOpenFoodFacts(c, JSON.parse(r.testo)) : null;
      if (!x) {
        setStato('niente');
        return;
      }
      setP({ ...x, id: `ean-${c}` });
      setG(x.porzione ?? (x.confezione && x.confezione <= 250 ? x.confezione : 100));
      setStato(null);
    } catch {
      setStato('rete');
    }
  };
  const [letta, setLetta] = useState(false);
  const foto = useRef<HTMLInputElement>(null);
  const etichetta = async (f: File) => {
    setStato('legge');
    try {
      const x = await a.leggiEtichetta(f, codice);
      setP({ ...x, id: codice ? `ean-${codice}` : slug(x.d.nome) });
      setLetta(true);
      setG(x.porzione ?? 100);
      setStato(null);
    } catch (e) {
      setStato(codice ? 'niente' : null);
      a.di((e as Error).message, undefined, 'errore');
    }
  };
  const allergie = p ? allergieIn(a.a.profilo(), p.d.nome, p.d.allergeni) : [];
  const nuovo = () => {
    setCodice('');
    setP(null);
    setStato(null);
    setScritto('');
  };
  const u = p?.d.bevanda || p?.d.liquido ? 'ml' : 'g';
  const senza = p && p.d.per100.energia_kcal == null;
  const voce = p && { nome: p.d.nome, alimento: p.id, grammi: g, come: 'etichetta' as const, per100: p.d.per100 };
  const passo = g < 30 ? 1 : g < 200 ? 5 : 10;
  return (
    <Foglio titolo={p ? p.d.nome : subito ? 'Etichetta' : 'Codice a barre'} chiudi={chiudi} alto>
      <input
        ref={foto}
        id="foto-etichetta"
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        onChange={e => {
          const f = e.target.files?.[0];
          if (f) void etichetta(f);
          e.target.value = '';
        }}
      />
      {subito && !p && stato !== 'legge' && (
        <div className="da-foto">
          <p>
            Inquadra la tabella dei valori, dritta e da vicino. Prima di aggiungere vedi tutti i numeri e puoi
            correggerli.
          </p>
          <button className="principale" onClick={() => foto.current?.click()}>
            <Camera size={18} />
            Fotografa l’etichetta
          </button>
        </div>
      )}
      {!codice && !subito && (
        <>
          <Mirino letto={c => void trova(c)} />
          <form
            className="correggi"
            onSubmit={e => {
              e.preventDefault();
              if (controllo(scritto)) void trova(scritto);
              else app.di('Questo numero non torna: ricontrolla le cifre', undefined, 'errore');
            }}>
            <input
              id="ean"
              inputMode="numeric"
              value={scritto}
              onChange={e => setScritto(e.target.value.replace(/\D/g, ''))}
              placeholder="Oppure scrivi il numero"
              aria-label="Numero del codice a barre"
            />
            <button className="tondo invia" aria-label="Cerca" disabled={scritto.length < 8}>
              <ScanBarcode size={20} />
            </button>
          </form>
        </>
      )}
      {stato === 'legge' && (
        <p className="stato correzione">
          <i className="onda" />
          Leggo l’etichetta
        </p>
      )}
      {stato === 'cerca' && (
        <p className="stato correzione">
          <i className="onda" />
          Cerco {codice}
        </p>
      )}
      {(stato === 'niente' || stato === 'rete') && (
        <>
          <p className="detto-da">
            {stato === 'rete' ? 'Non c’è rete per cercarlo adesso.' : 'Questo prodotto non è nell’archivio.'}{' '}
            {a.puoChiedere()
              ? 'Fotografa la tabella dei valori: la legge il modello, e la prossima volta basta il codice.'
              : 'Con un modello collegato potresti fotografare l’etichetta.'}
          </p>
          <div className="fila">
            {a.puoChiedere() && (
              <button className="principale" onClick={() => foto.current?.click()}>
                <Camera size={18} />
                Fotografa l’etichetta
              </button>
            )}
            <button className="secondario" onClick={() => void trova(codice)}>
              Riprova
            </button>
            <button className="secondario" onClick={nuovo}>
              Un altro codice
            </button>
          </div>
        </>
      )}
      {p && voce && (
        <>
          <div className="capo">
            <span className="kc">
              <b>{kcal(valoreVoce(voce, 'energia_kcal'))}</b> kcal
            </span>
            <small>{n1(valoreVoce(voce, 'proteine_g'))} g di proteine</small>
          </div>
          {allergie.length > 0 && (
            <p className="esito male" role="alert">
              Contiene {allergie.join(', ')}: l’hai segnato fra le allergie.
            </p>
          )}
          {(letta || senza) && (
            <>
              <Tabella per100={p.d.per100} metti={v => setP({ ...p, d: { ...p.d, per100: v } })} />
              {nonTorna(p.d.per100) && (
                <p className="esito male" role="status">
                  Le calorie non corrispondono a grassi, carboidrati e proteine: ricontrolla i numeri.
                </p>
              )}
            </>
          )}
          <div className="passo grande">
            <button
              aria-label="Meno"
              onClick={() => {
                vibra(5);
                setG(Math.max(1, g - passo));
              }}>
              <Minus size={22} />
            </button>
            <label>
              <input
                inputMode="decimal"
                key={g}
                defaultValue={g}
                aria-label="Quantità"
                onFocus={e => e.target.select()}
                onBlur={e => {
                  const x = Number(e.target.value.replace(',', '.'));
                  if (x > 0) setG(x);
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />{' '}
              {u}
            </label>
            <button
              aria-label="Più"
              onClick={() => {
                vibra(5);
                setG(g + passo);
              }}>
              <Plus size={22} />
            </button>
          </div>
          <div className="tocchi-q">
            {[
              p.porzione && [p.porzione, 'porzione'],
              [100, ''],
              p.confezione && [p.confezione / 2, 'mezza'],
              p.confezione && [p.confezione, 'tutta'],
            ]
              .filter((x): x is [number, string] => !!x)
              .filter((x, i, l) => l.findIndex(y => y[0] === x[0]) === i)
              .map(([q, n]) => (
                <button
                  key={q}
                  aria-pressed={g === q}
                  onClick={() => {
                    vibra(5);
                    setG(q);
                  }}>
                  <b>
                    {n0(q)} {u}
                  </b>
                  {n && <small>{n}</small>}
                </button>
              ))}
          </div>
          {senza && a.puoChiedere() && (
            <button className="secondario" onClick={() => foto.current?.click()}>
              <Camera size={18} />
              Mancano le calorie: fotografa l’etichetta
            </button>
          )}
          <button
            className="principale piena"
            disabled={!!senza}
            onClick={() => {
              void app.mangiaProdotto(p.id, p.d, g, giorno);
              chiudi();
            }}>
            Aggiungi
          </button>
          <p className="nota-g">
            I valori sono quelli della confezione, da Open Food Facts o dalla foto dell’etichetta: se un numero non
            torna, correggilo una volta e vale per sempre.
          </p>
        </>
      )}
    </Foglio>
  );
}
