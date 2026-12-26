// Quello che si vede solo guardando più giorni insieme: il conto del periodo, quanto ballano i giorni, cibo e peso.
import { useMemo, useState } from 'react';
import { giornoDi } from '../../nucleo/calcoli.ts';
import { pesoLiscio } from '../../nucleo/corpo.ts';
import { conto, media, periodo, raggruppa, sposta, type Periodo, type VoceConto } from '../../nucleo/periodo.ts';
import { useApp } from './stato.ts';
import { kcal, n0, n1, useLarghezza } from './pezzi.tsx';
import { Assi, intervallo, nomeSecchio, Quale, raccogli, Scheda, type Misura } from './grafici.tsx';
import { vibra } from './guscio.ts';

const NOME: Record<VoceConto['k'], string> = {
  energia_kcal: 'Energia',
  proteine_g: 'Proteine',
  carboidrati_g: 'Carboidrati',
  grassi_g: 'Grassi',
  fibra_g: 'Fibra',
};
const TINTA: Record<VoceConto['k'], string> = {
  energia_kcal: 'm0',
  proteine_g: 'm1',
  carboidrati_g: 'm2',
  grassi_g: 'm3',
  fibra_g: 'm4',
};
const TITOLO: Record<Periodo['vista'], string> = {
  settimana: 'Il conto della settimana',
  mese: 'Il conto del mese',
  trimestre: 'Il conto dei tre mesi',
  anno: 'Il conto dell’anno',
};
/** La barra arriva fino a una volta e un terzo l'obiettivo: la tacca sta sempre nello stesso punto e le righe si confrontano. */
const FONDO = 4 / 3;

function Asta({ v }: { v: VoceConto }) {
  if (!v.rif) return <span />;
  return (
    <span className={`asta ${TINTA[v.k]}`} aria-hidden>
      <i style={{ transform: `scaleX(${Math.min(1, v.tot / v.rif / FONDO)})` }} />
      <u style={{ left: `${100 / FONDO}%` }} />
    </span>
  );
}

/** Il totale mangiato contro la somma degli obiettivi, negli stessi giorni. È il numero che conta più di ogni giorno preso da solo. */
export function Conto({ p, ancora }: { p: Periodo; ancora: string }) {
  const a = useApp();
  const ver = a.versione();
  const [al, setAl] = useState(false);
  const c = useMemo(() => conto(a.a, p.giorni), [ver, p]);
  const prima = useMemo(() => conto(a.a, periodo(p.vista, sposta(p.vista, ancora, -1)).giorni), [ver, p]);
  const segnati = p.giorni.filter(g => a.a.pastiDel(g).length).length;
  if (!segnati) return null;
  if (!c.giorni)
    return (
      <Scheda larga t={TITOLO[p.vista]}>
        <p className="dettaglio">
          {segnati === 1 ? 'Un giorno segnato, ma a metà' : `${segnati} giorni segnati, tutti a metà`}. Il conto
          comincia dal primo giorno completo, con pranzo e cena.
        </p>
      </Scheda>
    );
  const e = c.voci[0];
  const q = al ? c.giorni : 1;
  const giu = prima.giorni >= 3 && c.giorni >= 3;
  const dE = giu ? e.tot / c.giorni - prima.voci[0].tot / prima.giorni : 0,
    dP = giu ? c.voci[1].tot / c.giorni - prima.voci[1].tot / prima.giorni : 0;
  const di = (x: number, k: VoceConto['k']) => (k === 'energia_kcal' ? kcal(x) : n0(x));
  const scarto = e.rif ? e.tot / e.rif - 1 : null;
  return (
    <Scheda
      larga
      className="conto"
      t={TITOLO[p.vista]}
      dice={
        <span className="segmenti piccoli" role="tablist">
          {[false, true].map(x => (
            <button
              key={String(x)}
              role="tab"
              aria-selected={al === x}
              onClick={() => {
                vibra(5);
                setAl(x);
              }}>
              {x ? 'Al giorno' : 'Totale'}
            </button>
          ))}
        </span>
      }
      sotto={
        <>
          {c.giorni === 1 ? 'Conta l’unico giorno completo' : `Contano i ${c.giorni} giorni completi`}
          {segnati > c.giorni ? `, su ${segnati} segnati` : ''}.
          {e.rif ? ' La tacca è l’obiettivo degli stessi giorni.' : ''}
        </>
      }>
      <p className="somma">
        <b>{di(e.tot / q, 'energia_kcal')}</b>
        <span>
          {e.rif ? `kcal su ${di(e.rif / q, 'energia_kcal')}` : 'kcal'}
          {scarto != null && (
            <small>
              {Math.abs(scarto) < 0.05
                ? 'in linea con l’obiettivo'
                : scarto > 0
                  ? `${n0(scarto * 100)}% sopra l’obiettivo`
                  : `${n0(-scarto * 100)}% sotto l’obiettivo`}
            </small>
          )}
        </span>
      </p>
      <Asta v={e} />
      <div className="righe-conto">
        {c.voci.slice(1).map(v => (
          <div key={v.k}>
            <span>{NOME[v.k]}</span>
            <Asta v={v} />
            <b>
              {di(v.tot / q, v.k)}
              <small>{v.rif ? ` di ${di(v.rif / q, v.k)}` : ''} g</small>
            </b>
          </div>
        ))}
      </div>
      {giu && (Math.abs(dE) >= 30 || Math.abs(dP) >= 3) && (
        <p className="dettaglio">
          Al giorno, rispetto al periodo prima: {dE > 0 ? '+' : '−'}
          {n0(Math.round(Math.abs(dE) / 10) * 10)} kcal, {dP > 0 ? '+' : '−'}
          {n0(Math.abs(dP))} g di proteine.
        </p>
      )}
    </Scheda>
  );
}

/** Una riga per settimana: i puntini sono i giorni, la tacca è la media. I giorni ballano, le settimane molto meno. */
export function Ballo({ p, ancora }: { p: Periodo; ancora: string }) {
  const a = useApp();
  const ver = a.versione();
  const [k, setK] = useState<Misura>('energia_kcal');
  const [r, L] = useLarghezza<HTMLDivElement>();
  // Una settimana o un mese da soli non bastano per un confronto: si guardano le ultime tredici settimane.
  const P = useMemo(() => (p.vista === 'anno' ? p : periodo('trimestre', ancora)), [p, ancora]);
  const D = useMemo(() => raccogli(a.a, P.giorni, P), [ver, P]);
  const righe = D.secchi
    .map(s => ({
      s,
      v: D.somme.slice(s.i, s.j).flatMap((x, i) => (x?.[k] != null && D.completi[s.i + i] ? [x[k]!] : [])),
    }))
    .filter(x => x.v.length)
    .slice(p.vista === 'settimana' || p.vista === 'mese' ? -8 : -13)
    .map(x => ({ ...x, m: media(x.v)! }));
  const tutti = righe.flatMap(x => x.v);
  if (righe.length < 2 || tutti.length < 5)
    return (
      <Scheda larga t="I giorni ballano, la media conta">
        <p className="dettaglio">Si riempie con due settimane di giorni completi.</p>
      </Scheda>
    );
  const ob =
    k === 'proteine_g' ? (a.a.profilo().proteine_g ?? null) : media(D.obiettivi.filter((_, i) => D.completi[i]));
  const lo0 = Math.min(...tutti, ob ?? Infinity),
    hi0 = Math.max(...tutti, ob ?? 0),
    b = (hi0 - lo0) * 0.05 || 1;
  const lo = lo0 - b,
    hi = hi0 + b;
  const sx = P.grana === 'mese' ? 78 : 96,
    dx = 46,
    R = 28,
    cima = 18;
  const x = (q: number) => sx + ((q - lo) / (hi - lo)) * (L - sx - dx);
  const f = (q: number) => (k === 'energia_kcal' ? kcal(q) : n0(q));
  const u = k === 'energia_kcal' ? 'kcal' : 'g';
  // Di quanto ci si allontana dalla media: un giorno qualunque, contro una settimana con almeno tre giorni.
  const buone = righe.filter(z => z.v.length >= 3);
  const m = media(tutti)!;
  const g1 = media(tutti.map(q => Math.abs(q - m)))!,
    g2 = buone.length >= 3 ? media(buone.map(z => Math.abs(z.m - media(buone.map(y => y.m))!)))! : null;
  return (
    <Scheda
      larga
      t="I giorni ballano, la media conta"
      dice={<Quale k={k} setK={setK} />}
      sotto={
        <>
          Un puntino è un giorno completo, la tacca è la media.
          {g2 != null &&
            g2 < g1 &&
            (P.grana === 'mese'
              ? ` Un giorno si allontana dalla media di ${f(g1)} ${u}, un mese di ${f(g2)}.`
              : ` Un giorno si allontana dalla media di ${f(g1)} ${u}, una settimana di ${f(g2)}.`)}
        </>
      }>
      <div ref={r}>
        {L > 0 && (
          <svg
            width={L}
            height={cima + righe.length * R}
            role="img"
            aria-label={righe.map(z => `${nomeSecchio(z.s, P.grana)}: ${f(z.m)} ${u}`).join(', ')}>
            {ob != null && (
              <>
                <line x1={x(ob)} x2={x(ob)} y1={cima - 3} y2={cima + righe.length * R} className="rif-v" />
                <text x={x(ob)} y={11} textAnchor="middle" className="t">
                  {`obiettivo ${f(ob)}`}
                </text>
              </>
            )}
            {righe.map((z, i) => {
              const y = cima + R * (i + 0.5);
              return (
                <g key={z.s.da}>
                  <text x="0" y={y + 4} className="t">
                    {nomeSecchio(z.s, P.grana)}
                  </text>
                  <line x1={x(Math.min(...z.v))} x2={x(Math.max(...z.v))} y1={y} y2={y} className="corda" />
                  {z.v.map((q, j) => (
                    <circle key={j} cx={x(q)} cy={y} r="4" className="velato" />
                  ))}
                  <line x1={x(z.m)} x2={x(z.m)} y1={y - 9} y2={y + 9} className="tacca" />
                  <text x={L} y={y + 5} textAnchor="end" className="et">
                    {f(z.m)}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </Scheda>
  );
}

/** Quanto si mangia e che cosa fa il peso, settimana per settimana: due strisce sullo stesso tempo, ognuna con la sua scala. */
export function CiboPeso({ p, ancora }: { p: Periodo; ancora: string }) {
  const a = useApp();
  const ver = a.versione();
  const [r, L] = useLarghezza<HTMLDivElement>();
  const [qui, setQui] = useState<number | null>(null);
  const P = useMemo(() => (p.vista === 'anno' ? p : periodo('trimestre', ancora)), [p, ancora]);
  const D = useMemo(() => raccogli(a.a, P.giorni, P), [ver, P]);
  const G = raggruppa(
    D.somme.map((x, i) => (D.meta[i] ? null : (x?.energia_kcal ?? null))),
    D.secchi,
  );
  const liscio = useMemo(() => new Map(pesoLiscio(a.a).map(x => [x.giorno, x.kg])), [ver]);
  const kg = D.secchi.map(s => media(D.giorni.slice(s.i, s.j).map(g => liscio.get(g))));
  const conDue = D.secchi.filter((_, i) => G[i].v != null && kg[i] != null).length;
  if (conDue < 3)
    return (
      <Scheda larga t="Quanto mangi e il tuo peso">
        <p className="dettaglio">Si riempie con tre settimane che hanno sia giorni completi sia una pesata.</p>
      </Scheda>
    );
  const N = D.secchi.length,
    passo = L / N,
    w = Math.min(20, passo - 3);
  const A = 74,
    B = 64;
  const vk = G.map(g => g.v),
    mk = Math.max(...vk.map(x => x ?? 0)) * 1.05;
  const pesi = kg.filter((x): x is number => x != null);
  const lo = Math.min(...pesi) - 0.3,
    hi = Math.max(...pesi) + 0.3;
  const y = (q: number) => 6 + ((hi - q) / (hi - lo)) * (B - 12);
  const pt = kg.flatMap((q, i) => (q == null ? [] : [[passo * (i + 0.5), y(q)] as const]));
  const uk = pesi.at(-1)! - pesi[0];
  const tocca = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    const i = Math.max(0, Math.min(N - 1, Math.floor(((e.clientX - b.left) / b.width) * N)));
    if (i !== qui) {
      vibra(4);
      setQui(i);
    }
  };
  const mira = qui != null && passo * (qui + 0.5);
  return (
    <Scheda
      larga
      t="Quanto mangi e il tuo peso"
      dice={
        <small>
          {qui != null
            ? nomeSecchio(D.secchi[qui], D.grana)
            : intervallo(P.da, P.a > giornoDi(new Date()) ? giornoDi(new Date()) : P.a)}
        </small>
      }
      sotto="Una settimana di peso è quasi tutta acqua: qui conta la direzione di un mese o più.">
      <div
        className="tela due-strisce"
        ref={r}
        onPointerDown={tocca}
        onPointerMove={e => {
          if (e.pointerType === 'mouse' || e.buttons) tocca(e);
        }}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') setQui(null);
        }}
        onPointerLeave={() => setQui(null)}
        onPointerCancel={() => setQui(null)}>
        <p>
          Mangiato <b>{kcal(qui != null ? vk[qui] : media(vk))} kcal</b> al giorno
        </p>
        {L > 0 && (
          <svg width={L} height={A} role="img" aria-label="Energia media al giorno">
            <line x1="0" x2={L} y1={A - 0.5} y2={A - 0.5} className="base" />
            {vk.map((q, i) =>
              q == null ? null : (
                <rect
                  key={i}
                  x={passo * (i + 0.5) - w / 2}
                  y={A - (q / mk) * A}
                  width={w}
                  height={(q / mk) * A}
                  rx={3}
                  className={`m1 ${qui != null && qui !== i ? 'no' : ''}`}
                />
              ),
            )}
            {mira !== false && <line x1={mira} x2={mira} y1="0" y2={A} className="mira" />}
          </svg>
        )}
        <p>
          Peso{' '}
          <b>
            {qui != null
              ? kg[qui] == null
                ? '–'
                : `${n1(kg[qui])} kg`
              : `${uk > 0 ? '+' : uk < 0 ? '−' : ''}${n1(Math.abs(uk))} kg`}
          </b>
          {qui == null && ' dall’inizio'}
        </p>
        {L > 0 && (
          <svg width={L} height={B} role="img" aria-label="Peso medio, senza i su e giù" className="t-corpo">
            <line x1="0" x2={L} y1={B - 0.5} y2={B - 0.5} className="base" />
            <polyline points={pt.map(q => q.join()).join(' ')} className="filo" />
            {pt.map((q, i) => (
              <circle key={i} cx={q[0]} cy={q[1]} r="4" />
            ))}
            {mira !== false && <line x1={mira} x2={mira} y1="0" y2={B} className="mira" />}
          </svg>
        )}
      </div>
      <Assi D={D} />
    </Scheda>
  );
}
