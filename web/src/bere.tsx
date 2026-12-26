import { tn } from '../../nucleo/lingua.ts';
import { useMemo, useState, type ReactNode } from 'react';
import { Coffee, Droplet, Minus, Plus, X } from 'lucide-react';
import { bereDel, bevandeRapide, dosi, giornoDi, residuo, ultimoSorso, type Bevuta } from '../../nucleo/calcoli.ts';
import { ACQUA, RIF_CAFFEINA } from '../../nucleo/tipi.ts';
import { useApp } from './stato.ts';
import { Foglio, n0, n1, useLarghezza } from './pezzi.tsx';
import { rifAcqua } from '../../nucleo/persona.ts';
import { acquaDi, caffe as limiteCaffe, hm } from '../../nucleo/corpo.ts';
import { dettoCaffe } from './corpo.tsx';
import { vibra } from './guscio.ts';
import { SiSegna } from './ripete.tsx';
import { totaleBere, type CosaBevi } from '../../nucleo/bere.ts';
import { useTrascina } from './trascina.ts';
import type { Vai } from './main.tsx';

export const litri = (ml: number) => (ml < 1000 ? `${n0(ml)} ml` : `${n1(ml / 1000)} l`);

/** Due righe sottili sotto la curva: il livello si vede, il + aggiunge l'ultima cosa che hai usato, il − toglie l'ultima segnata. */
export function Contatori({ giorno, apri }: { giorno: string; apri: Vai['apri'] }) {
  const a = useApp();
  const p = a.a.profilo();
  const ra = acquaDi(a.a, giorno).ml,
    rc = p.caffeina_mg ?? RIF_CAFFEINA;
  const rapide = bevandeRapide(a.a);
  const caffe = rapide.find(x => x.nome === a.pref.caffe) ?? rapide[0];
  const foglio = () => apri({ tipo: 'bere', giorno });
  const oggi = giorno === giornoDi(new Date());
  const lim = limiteCaffe(a.a, giorno, caffe.caffeina_mg ?? 63);
  const acq = a.conAcqua(),
    caf = a.conCaffe();
  if (!acq && !caf) return null;
  const meno = (caffeina: boolean) => {
    const u = ultimoSorso(a.a, giorno, caffeina);
    return (
      u && (
        <button
          className="tondo meno"
          aria-label={`Togli ${u.d.nome} delle ${u.d.ora}`}
          onClick={() => {
            vibra(8);
            void a.togli('sorso', u.id, dice(u.d.nome, u.d.ml, u.d.caffeina_mg));
          }}>
          <Minus size={20} />
        </button>
      )
    );
  };
  return (
    <div className={`contatori ${acq && caf ? '' : 'uno'}`} data-id="bere">
      {acq && (
        <Conta
          c="acqua"
          giorno={giorno}
          pieno={ra}
          apri={foglio}
          meno={meno(false)}
          dice={`su ${litri(ra)}`}
          piu={`Aggiungi ${a.pref.acqua} ml di acqua`}
          aggiungi={() => void a.bevi({ nome: 'Acqua', ml: a.pref.acqua }, giorno)}
        />
      )}
      {caf && (
        <Conta
          c="caffe"
          giorno={giorno}
          pieno={rc}
          apri={foglio}
          meno={meno(true)}
          dice={oggi && lim.noto ? dettoCaffe(lim) : 'caffeina'}
          piu={`Aggiungi ${tn(caffe.nome)}`}
          aggiungi={() => void a.bevi(caffe, giorno)}
        />
      )}
    </div>
  );
}
const scritto = (c: CosaBevi, v: number, tira = false) =>
  c === 'caffe' ? `${n0(v)} mg` : tira ? `${n0(v)} ml` : litri(v);
/** La pastiglia in Oggi: un tocco apre, il + e il − segnano, e trascinando si sceglie il totale. */
function Conta({
  c,
  giorno,
  pieno,
  apri,
  meno,
  dice,
  piu,
  aggiungi,
}: {
  c: CosaBevi;
  giorno: string;
  pieno: number;
  apri: () => void;
  meno: ReactNode;
  dice: string;
  piu: string;
  aggiungi: () => void;
}) {
  const a = useApp();
  const { tot, minimo } = totaleBere(a.a, giorno, c);
  const t = useTrascina({ v: tot, min: minimo, pieno, fine: q => void a.regola(c, q, giorno) });
  const I = c === 'acqua' ? Droplet : Coffee;
  return (
    <div className={`conta ${c} ${t.tira ? 'tira' : ''}`} {...t.gesti}>
      <i style={{ transform: `scaleX(${Math.min(1, t.v / pieno)})` }} />
      {meno}
      <button
        className={`dato ${meno ? 'stretto' : ''}`}
        onClick={apri}
        aria-label={`${c === 'acqua' ? 'Bevuti' : 'Caffeina'} ${scritto(c, tot)}. Apri`}>
        <I size={meno ? 15 : 19} />
        <span>
          <b>{scritto(c, t.v, t.tira)}</b>
          <small>{dice}</small>
        </span>
      </button>
      <button className="tondo" aria-label={piu} onClick={aggiungi}>
        <Plus size={20} />
      </button>
    </div>
  );
}
/** La barra grande nel foglio: la stessa cosa, con più spazio per il dito. */
function Regola({ c, giorno, pieno }: { c: CosaBevi; giorno: string; pieno: number }) {
  const a = useApp();
  const { tot, minimo } = totaleBere(a.a, giorno, c);
  const fine = (q: number) => void a.regola(c, q, giorno);
  const t = useTrascina({ v: tot, min: minimo, pieno, fine });
  const u = c === 'acqua' ? 'ml' : 'mg';
  const [scrivo, setScrivo] = useState(false);
  return (
    <div className={`regola ${t.tira ? 'tira' : ''}`}>
      <div
        className="binario"
        {...t.gesti}
        {...t.tasti}
        aria-label={c === 'acqua' ? 'Quanto hai bevuto oggi' : 'Caffeina di oggi'}
        aria-valuetext={`${n0(t.v)} ${u}`}
        onDoubleClick={() => setScrivo(true)}>
        <i style={{ transform: `scaleX(${Math.min(1, t.v / pieno)})` }} />
        <span>
          <b>{n0(t.v)}</b> {u}
          <small>su {n0(pieno)}</small>
        </span>
        <em aria-hidden>‹ trascina ›</em>
      </div>
      {scrivo ? (
        <form
          className="scrivi-q"
          onSubmit={e => {
            e.preventDefault();
            const q = Number(new FormData(e.currentTarget).get('q'));
            if (q >= 0) fine(Math.max(minimo, Math.round(q)));
            setScrivo(false);
          }}>
          <input
            name="q"
            type="number"
            inputMode="numeric"
            autoFocus
            defaultValue={tot}
            aria-label={`Totale in ${u}`}
          />
          <button className="secondario">Fatto</button>
        </form>
      ) : (
        <button className="link" onClick={() => setScrivo(true)}>
          Scrivi il totale
        </button>
      )}
    </div>
  );
}
const dice = (nome: string, ml: number, mg?: number) =>
  `${tn(nome)}${ml || mg ? `, ${mg ? `${n0(mg)} mg` : `${n0(ml)} ml`}` : ''}`;

/** Le cose segnate: la × toglie, toccando il nome si correggono ora, ml e caffeina. */
function Segnati({ voci, caffe }: { voci: Bevuta[]; caffe?: boolean }) {
  const a = useApp();
  const [sel, setSel] = useState<string | null>(null);
  const r = sel ? a.a.prendi('sorso', sel) : undefined;
  if (!voci.length) return null;
  const numero = (k: 'ml' | 'caffeina_mg', nome: string, u: string) => (
    <label>
      {nome}
      <span className="campo">
        <input
          id={`s-${k}`}
          key={`${sel}${r!.d[k]}`}
          inputMode="numeric"
          defaultValue={r!.d[k] || ''}
          placeholder="–"
          onBlur={e => {
            const v = Number(e.target.value.replace(',', '.'));
            if (e.target.value.trim() && v >= 0 && v !== r!.d[k]) void a.metti('sorso', sel!, { ...r!.d, [k]: v });
          }}
        />
        <small>{u}</small>
      </span>
    </label>
  );
  return (
    <div className="segnati">
      <div className="chips">
        {voci
          .slice()
          .reverse()
          .map((v, i) => {
            const t = caffe ? (v.caffeina ? `${n0(v.caffeina)} mg` : '') : v.ml ? `${n0(v.ml)} ml` : 'da stimare';
            return (
              <span key={v.id ?? `p${i}`} className={sel && sel === v.id ? 'scelta' : ''}>
                {v.id ? (
                  <button
                    className="nome"
                    aria-expanded={sel === v.id}
                    onClick={() => {
                      vibra(5);
                      setSel(sel === v.id ? null : v.id!);
                    }}>
                    <time>{v.ora}</time>
                    {v.acqua ? '' : `${tn(v.nome)} `}
                    <b>{t}</b>
                  </button>
                ) : (
                  <span className="nome">
                    <time>{v.ora}</time>
                    {tn(v.nome)} <b>{t}</b>
                    <small>in un pasto</small>
                  </span>
                )}
                {v.id && (
                  <button
                    className="via"
                    aria-label={`Togli ${v.nome} delle ${v.ora}`}
                    onClick={() => {
                      vibra(8);
                      if (sel === v.id) setSel(null);
                      void a.togli('sorso', v.id!, dice(v.nome, v.ml, v.caffeina));
                    }}>
                    <X size={16} />
                  </button>
                )}
              </span>
            );
          })}
      </div>
      {r && voci.some(v => v.id === sel) && (
        <div className="ritocco">
          <label>
            Ora
            <input
              id="s-ora"
              type="time"
              key={`${sel}${r.d.ora}`}
              defaultValue={r.d.ora}
              onBlur={e => {
                if (/^\d{2}:\d{2}$/.test(e.target.value) && e.target.value !== r.d.ora)
                  void a.metti('sorso', sel!, { ...r.d, ora: e.target.value });
              }}
            />
          </label>
          {numero('ml', 'Quantità', 'ml')}
          {caffe && numero('caffeina_mg', 'Caffeina', 'mg')}
          <SiSegna t="sorso" id={sel!} />
        </div>
      )}
    </div>
  );
}

/** La caffeina nel corpo, ora per ora. Curva stimata da dosi vere, comprese quelle di ieri. */
export function Circolo({ giorno }: { giorno: string }) {
  const a = useApp();
  const v = a.versione();
  const [r, L] = useLarghezza<HTMLDivElement>();
  const [dito, setDito] = useState<number | null>(null);
  const H = 128,
    sotto = 18;
  const ds = useMemo(() => dosi(a.a, giorno), [v, giorno]);
  const lim = limiteCaffe(a.a, giorno, 63);
  const q = (t: number) => ds.reduce((s, d) => s + residuo(d.mg, t - d.t), 0);
  const adesso = giorno === giornoDi(new Date()) ? new Date().getHours() + new Date().getMinutes() / 60 : null;
  const pt = Array.from({ length: 97 }, (_, i) => ({ t: i / 4, m: q(i / 4) }));
  const max = Math.max(60, ...pt.map(p => p.m)) * 1.12;
  const x = (t: number) => (t / 24) * L,
    y = (m: number) => H - sotto - (m / max) * (H - sotto - 14);
  const t = dito ?? adesso ?? 23;
  const muovi = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    setDito(Math.max(0, Math.min(24, ((e.clientX - b.left) / b.width) * 24)));
  };
  const linea = pt.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.m).toFixed(1)}`).join('');
  const ore = (h: number) =>
    `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  return (
    <div className="scheda caffe-c">
      <header>
        <h3>In circolo</h3>
        <b>
          {n0(q(t))} mg<small> alle {ore(t)}</small>
        </b>
      </header>
      <div
        ref={r}
        className="tela-libera"
        style={{ height: H }}
        onPointerDown={muovi}
        onPointerMove={e => {
          if (e.pointerType === 'mouse' || e.buttons) muovi(e);
        }}
        onPointerLeave={() => setDito(null)}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') setDito(null);
        }}
        onPointerCancel={() => setDito(null)}>
        {L > 0 && (
          <svg width={L} height={H} role="img" aria-label={`Caffeina stimata in circolo: ${n0(q(23))} mg alle 23`}>
            {[0, 6, 12, 18].map(o => (
              <text key={o} x={x(o)} y={H - 3} className="t">
                {o}
              </text>
            ))}
            <text x={L} y={H - 3} className="t" textAnchor="end">
              24
            </text>
            <line x1="0" x2={L} y1={H - sotto} y2={H - sotto} className="base" />
            {ds.length > 0 && (
              <>
                <path d={`${linea}L${L},${H - sotto}L0,${H - sotto}Z`} className="area" />
                <path d={linea} className="traccia" />
                {ds
                  .filter(d => d.t >= 0)
                  .map((d, i) => (
                    <circle key={i} cx={x(d.t)} cy={H - sotto} r="4.5" className="dose" />
                  ))}
                <line x1={x(t)} x2={x(t)} y1="6" y2={H - sotto} className="mira" />
                <circle cx={x(t)} cy={y(q(t))} r="5.5" className="qui" />
              </>
            )}
          </svg>
        )}
        {!ds.length && <p className="attesa">Nessuna caffeina segnata</p>}
      </div>
      <small className="nota-c">
        {lim.noto && adesso != null
          ? `${lim.entro == null ? 'Per dormire bene, per oggi meglio basta' : `Per dormire bene un altro espresso va bene fino alle ${hm(lim.entro)}`}: di solito ti addormenti alle ${hm(lim.letto)}. `
          : ''}
        Stima: in media si dimezza in cinque ore, ma varia molto da persona a persona.
      </small>
    </div>
  );
}

export function FoglioBere({ giorno, chiudi }: { giorno: string; chiudi: () => void }) {
  const a = useApp();
  const b = bereDel(a.a, giorno);
  const p = a.a.profilo();
  const solo = b.voci.filter(v => v.acqua).reduce((s, v) => s + v.ml, 0);
  const rif = (k: 'acqua_ml' | 'caffeina_mg', def: number, u: string, nome: string) => (
    <label>
      {nome}
      <span className="campo">
        <input
          id={`b-${k}`}
          key={String(p[k])}
          inputMode="numeric"
          defaultValue={p[k] ?? def}
          onBlur={e => {
            const v = Number(e.target.value);
            if (v > 0 && v !== (p[k] ?? def)) void a.metti('profilo', 'io', { ...p, [k]: v });
          }}
        />
        <small>{u}</small>
      </span>
    </label>
  );
  return (
    <Foglio titolo="Da bere" chiudi={chiudi} alto>
      {a.conAcqua() && (
        <section className="bevi acqua">
          <h3>
            <Droplet size={20} />
            Acqua e altro
            {b.ml > solo && solo > 0 && <small>di cui acqua {litri(solo)}</small>}
          </h3>
          <Regola c="acqua" giorno={giorno} pieno={acquaDi(a.a, giorno).ml} />
          <div className="tocchi">
            {ACQUA.map(q => (
              <button key={q} onClick={() => void a.bevi({ nome: 'Acqua', ml: q }, giorno)}>
                <Droplet size={14 + ACQUA.indexOf(q) * 3} />
                <b>{q}</b>
                <small>ml</small>
              </button>
            ))}
          </div>
          <Segnati voci={b.voci.filter(v => !v.caffeina)} />
        </section>
      )}
      {a.conCaffe() && (
        <section className="bevi caffe">
          <h3>
            <Coffee size={20} />
            Caffeina
          </h3>
          <Regola c="caffe" giorno={giorno} pieno={p.caffeina_mg ?? RIF_CAFFEINA} />
          <div className="tocchi">
            {bevandeRapide(a.a).map(q => (
              <button key={q.nome} onClick={() => void a.bevi(q, giorno)}>
                <b className="n">{tn(q.nome)}</b>
                <small>{q.caffeina_mg} mg</small>
              </button>
            ))}
          </div>
          {a.conModello() && (
            <p className="nota-g">
              Per qualsiasi altra cosa scrivila nella casella, per esempio «un ginseng»: ml e caffeina li stima l’IA, e
              poi la trovi qui.
            </p>
          )}
          <Segnati caffe voci={b.voci.filter(v => v.caffeina > 0)} />
          <Circolo giorno={giorno} />
        </section>
      )}
      <details className="altro">
        <summary>Riferimenti</summary>
        <div className="modulo griglia">
          {a.conAcqua() && rif('acqua_ml', rifAcqua(p), 'ml', 'Da bere al giorno')}
          {a.conCaffe() && rif('caffeina_mg', RIF_CAFFEINA, 'mg', 'Caffeina al giorno')}
        </div>
        <p className="nota-g">
          Due litri bevuti sono la parte da bere dei 2,5 l d’acqua al giorno che EFSA indica per un uomo adulto. 400 mg
          di caffeina è la quantità che EFSA non associa a rischi negli adulti sani.
        </p>
      </details>
    </Foglio>
  );
}
