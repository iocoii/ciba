// I grafici di Andamento. Regola unica: si disegna solo quello che c'è. Senza dati resta la cornice vuota, mai un esempio finto.
import { tn } from '../../nucleo/lingua.ts';
import { useMemo, useState, type ReactNode } from 'react';
import {
  bereDel,
  dataDi,
  giornoDi,
  sommaPasti,
  spostaGiorno,
  valoreVoce,
  type Archivio,
} from '../../nucleo/calcoli.ts';
import { MOMENTI, NUTRIENTI, type Band, type Pasto, type Valori, type Voce } from '../../nucleo/tipi.ts';
import { dataBreve, dataMedia, kcal, maiusc, n0, n1, useLarghezza } from './pezzi.tsx';
import { bandDi, leggiFasi, pocoPortata } from '../../nucleo/band.ts';
import { completo, confronti, obiettivo } from '../../nucleo/corpo.ts';
import { vibra } from './guscio.ts';

export interface Dati {
  giorni: string[];
  pasti: Pasto[][];
  somme: (Valori | null)[];
  acqua: (number | null)[];
  caffeina: (number | null)[];
  dosi: { i: number; h: number; mg: number; nome: string }[];
  band: (Band | undefined)[];
  att: (number | null)[];
  peso: (number | null)[];
  voci: Voce[];
  /** giorni in cui è segnato tutto, e l'obiettivo di ognuno */ completi: boolean[];
  obiettivi: (number | null)[];
}
const ore = (o: string) => Number(o.slice(0, 2)) + Number(o.slice(3, 5)) / 60;
export function raccogli(a: Archivio, giorni: string[]): Dati {
  const pasti = giorni.map(g => a.pastiDel(g).map(p => p.d));
  const bere = giorni.map(g => bereDel(a, g));
  const att = a.tutte('attivita');
  return {
    giorni,
    pasti,
    somme: pasti.map(l => (l.length ? sommaPasti(l).valori : null)),
    acqua: bere.map(b => b.ml || null),
    caffeina: bere.map(b => (b.voci.length ? b.caffeina : null)),
    dosi: bere.flatMap((b, i) =>
      b.voci.filter(v => v.caffeina > 0).map(v => ({ i, h: ore(v.ora), mg: v.caffeina, nome: v.nome })),
    ),
    band: giorni.map(g => bandDi(a, g)),
    completi: giorni.map(g => completo(a, g).si),
    obiettivi: giorni.map((g, i) => (pasti[i].length ? obiettivo(a, g).energia : null)),
    att: giorni.map(g => att.filter(x => x.d.giorno === g).reduce((s, x) => s + (x.d.minuti ?? 0), 0) || null),
    peso: giorni.map(g => a.prendi('peso', g)?.d.kg ?? null),
    voci: pasti.flat().flatMap(p => p.voci),
  };
}
export interface Mira {
  qui: number | null;
  setQui: (i: number | null) => void;
}

export function Scheda({
  t,
  dice,
  sotto,
  children,
  larga,
  className,
}: {
  t: string;
  dice?: ReactNode;
  sotto?: ReactNode;
  children: ReactNode;
  larga?: boolean;
  className?: string;
}) {
  return (
    <section className={`scheda ${larga ? 'larga' : ''} ${className ?? ''}`}>
      <header>
        <h3>{t}</h3>
        <b>{dice}</b>
      </header>
      {children}
      {sotto && <small className="nota-c">{sotto}</small>}
    </section>
  );
}
const Vuoto = ({ h, children }: { h: number; children: ReactNode }) => (
  <div className="cornice" style={{ height: h }}>
    <p className="attesa">{children}</p>
  </div>
);
/** Le date sotto un grafico: si deve sempre capire di quando sono i dati. */
function Date3({ D, sx = 0 }: { D: Dati; sx?: number }) {
  const N = D.giorni.length;
  return (
    <div className="date3" style={{ paddingLeft: sx }}>
      {[0, (N - 1) >> 1, N - 1].map(i => (
        <span key={i}>{dataBreve(dataDi(D.giorni[i]))}</span>
      ))}
    </div>
  );
}
const gradino = (q: number) => (q <= 0 ? 0 : q < 0.2 ? 1 : q < 0.4 ? 2 : q < 0.65 ? 3 : q < 0.95 ? 4 : 5);

/** Una misura per giorno. L'asse dei giorni è lo stesso in tutti i grafici: dove passa il dito si leggono tutti insieme. */
export function Giorni({
  nome,
  u,
  v,
  rif,
  rifNome = 'riferimento',
  f = n0,
  D,
  mira,
  tinta = 'cibo',
  linea,
  vuoto,
  larga,
  poco,
  pocoDice = 'Chiari: band al polso meno di 12 ore, fuori dalla media.',
  rifs,
}: {
  nome: string;
  u: string;
  v: (number | null)[];
  rif?: number;
  rifNome?: string;
  f?: (x: number) => string;
  D: Dati;
  mira: Mira;
  tinta?: 'cibo' | 'acqua' | 'caffe' | 'corpo' | 'moto' | 'notte' | 'cuore';
  linea?: boolean;
  vuoto: string;
  larga?: boolean;
  /** giorni misurati solo in parte: chiari, e fuori dalla media */ poco?: boolean[];
  pocoDice?: string;
  /** un obiettivo diverso per ogni giorno */ rifs?: (number | null)[];
}) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const { qui, setQui } = mira;
  const H = 84;
  const ha = v.filter((x): x is number => x != null);
  const N = D.giorni.length;
  const passo = L / N;
  const w = Math.min(20, Math.max(2, passo - 2));
  const lo = linea && ha.length ? Math.min(...ha) - 1 : 0,
    hi =
      linea && ha.length ? Math.max(...ha) + 1 : Math.max(rif ?? 0, ...ha, ...(rifs ?? []).map(x => x ?? 0), 1) * 1.08;
  const y = (q: number) => H - ((q - lo) / (hi - lo)) * (H - 4);
  const pieni = v.filter((x, i): x is number => x != null && !poco?.[i]);
  const conta = pieni.length ? pieni : ha;
  const media = conta.length ? conta.reduce((s, x) => s + x, 0) / conta.length : null;
  const mezzi = pieni.length > 0 && pieni.length < ha.length;
  const ultimo = v.reduce<number>((u, x, i) => (x == null ? u : i), 0);
  const val = qui != null ? v[qui] : null;
  const pt = v.map((q, i) => (q == null ? null : ([passo * (i + 0.5), y(q)] as const))).filter(q => !!q);
  // Dove mancano giorni la linea si interrompe: il peso invece si segna di rado e resta unito.
  const tratti: (readonly [number, number])[][] = [];
  {
    let u = -99;
    v.forEach((q, i) => {
      if (q == null) return;
      if ((tinta !== 'corpo' && i - u > 2) || !tratti.length) tratti.push([]);
      tratti.at(-1)!.push([passo * (i + 0.5), y(q)]);
      u = i;
    });
  }
  const muovi = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    const i = Math.max(0, Math.min(N - 1, Math.floor(((e.clientX - b.left) / b.width) * N)));
    if (i !== qui) {
      vibra(4);
      setQui(i);
    }
  };
  const num = (x: number) => (
    <>
      {f(x)}
      {u ? ` ${u}` : ''}
    </>
  );
  if (!ha.length)
    return (
      <Scheda t={nome} larga={larga}>
        <Vuoto h={H}>{vuoto}</Vuoto>
      </Scheda>
    );
  return (
    <Scheda
      t={nome}
      larga={larga}
      className={`t-${tinta}`}
      dice={
        qui != null ? (
          <>
            {val == null ? <small>nessun dato</small> : num(val)}
            <small> {dataBreve(dataDi(D.giorni[qui]))}</small>
          </>
        ) : linea ? (
          <>
            {num(ha.at(-1)!)}
            <small> il {dataBreve(dataDi(D.giorni[ultimo]))}</small>
          </>
        ) : (
          <>
            {num(media!)}
            <small>
              {' '}
              media di {conta.length} {conta.length === 1 ? 'giorno' : 'giorni'}
            </small>
          </>
        )
      }
      sotto={
        [
          rif && `Tratteggio: ${rifNome} ${f(rif)} ${u}.`,
          rifs?.some(x => x != null) && 'Trattino: l’obiettivo di quel giorno, più alto se ti sei mosso di più.',
          mezzi && pocoDice,
        ]
          .filter(Boolean)
          .join(' ') || undefined
      }>
      <div
        ref={r}
        className="tela"
        style={{ height: H }}
        onPointerDown={muovi}
        onPointerMove={e => {
          if (e.pointerType === 'mouse' || e.buttons) muovi(e);
        }}
        onPointerLeave={() => setQui(null)}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') setQui(null);
        }}
        onPointerCancel={() => setQui(null)}>
        {L > 0 && (
          <svg
            width={L}
            height={H}
            role="img"
            aria-label={`${nome}: ${ha.length} giorni con dati, media ${f(media!)} ${u}`}>
            <line x1="0" x2={L} y1={H - 0.5} y2={H - 0.5} className="base" />
            {linea ? (
              <>
                {tratti.map((q, i) => (
                  <polyline key={`f${i}`} points={q.map(z => z.join()).join(' ')} className="filo" />
                ))}
                {pt.map((q, i) => (
                  <circle key={i} cx={q![0]} cy={q![1]} r="4" />
                ))}
              </>
            ) : (
              v.map((q, i) => {
                if (q == null) return null;
                const x = passo * (i + 0.5) - w / 2,
                  Y = Math.min(y(q), H - 2),
                  R = Math.min(4, w / 2, H - Y);
                return (
                  <path
                    key={D.giorni[i]}
                    className={`${qui === i ? 'si' : qui != null ? 'no' : ''} ${mezzi && poco?.[i] ? 'poco' : ''}`}
                    style={{ '--n': i } as React.CSSProperties}
                    d={`M${x},${H}V${Y + R}Q${x},${Y} ${x + R},${Y}H${x + w - R}Q${x + w},${Y} ${x + w},${Y + R}V${H}Z`}
                  />
                );
              })
            )}
            {rifs?.map((q, i) =>
              q == null ? null : (
                <line key={`o${i}`} x1={passo * i + 1} x2={passo * (i + 1) - 1} y1={y(q)} y2={y(q)} className="meta" />
              ),
            )}
            {rif && y(rif) > 0 ? <line x1="0" x2={L} y1={y(rif)} y2={y(rif)} className="rif" /> : null}
            {qui != null && <line x1={passo * (qui + 0.5)} x2={passo * (qui + 0.5)} y1="0" y2={H} className="mira" />}
          </svg>
        )}
      </div>
      <Date3 D={D} />
    </Scheda>
  );
}

/** Ventisei settimane in un colpo d'occhio. */
export function Mesi({ a, rif, vaiGiorno }: { a: Archivio; rif: number; vaiGiorno: (g: string) => void }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const oggi = giornoDi(new Date());
  const S = 26;
  const lun = spostaGiorno(oggi, -((dataDi(oggi).getDay() + 6) % 7));
  const inizio = spostaGiorno(lun, -7 * (S - 1));
  const tot = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of a.tutte('pasto'))
      m.set(
        p.d.giorno,
        (m.get(p.d.giorno) ?? 0) + p.d.voci.reduce((s, v) => s + (valoreVoce(v, 'proteine_g') ?? 0), 0),
      );
    return m;
  }, [a.righe.size, a.tutte('pasto').length]);
  const p = L / S,
    c = p - 2.5;
  const mesi: { x: number; t: string }[] = [];
  for (let s = 0; s < S; s++) {
    const d = dataDi(spostaGiorno(inizio, s * 7));
    if (d.getDate() <= 7) mesi.push({ x: s * p, t: new Intl.DateTimeFormat('it-IT', { month: 'short' }).format(d) });
  }
  const n = [...tot.keys()].filter(g => g >= inizio).length;
  return (
    <Scheda
      larga
      t="Sei mesi"
      dice={
        <>
          {n}
          <small> {n === 1 ? 'giorno registrato' : 'giorni registrati'}</small>
        </>
      }
      sotto={
        <span className="scala">
          meno proteine
          {[1, 2, 3, 4, 5].map(k => (
            <i key={k} className={`g${k}`} />
          ))}
          {n0(rif)} g o più
        </span>
      }>
      <div ref={r}>
        {L > 0 && (
          <svg
            width={L}
            height={p * 7 + 17}
            role="group"
            aria-label="Proteine per giorno negli ultimi sei mesi"
            className="mesi">
            {mesi.map(m => (
              <text key={m.x} x={m.x} y="11" className="t">
                {m.t}
              </text>
            ))}
            {Array.from({ length: S * 7 }, (_, i) => {
              const g = spostaGiorno(inizio, i);
              if (g > oggi) return null;
              const q = tot.get(g);
              return (
                <rect
                  key={g}
                  x={Math.floor(i / 7) * p}
                  y={17 + (i % 7) * p}
                  width={c}
                  height={c}
                  rx={Math.min(4, c / 3.2)}
                  className={q ? `g${gradino(q / rif)} vivo` : 'g0'}
                  style={{ '--n': Math.floor(i / 7) } as React.CSSProperties}
                  onClick={q ? () => vaiGiorno(g) : undefined}>
                  <title>{`${dataMedia(dataDi(g))}: ${q ? `${n0(q)} g di proteine` : 'niente di registrato'}`}</title>
                </rect>
              );
            })}
          </svg>
        )}
      </div>
    </Scheda>
  );
}

/** Da che cosa arrivano le calorie, giorno per giorno. */
export function MacroGiorni({ D, mira }: { D: Dati; mira: Mira }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const { qui, setQui } = mira;
  const H = 120;
  const K = [
    ['proteine_g', 4, 'm1', 'Proteine'],
    ['carboidrati_g', 4, 'm2', 'Carbo'],
    ['grassi_g', 9, 'm3', 'Grassi'],
  ] as const;
  const ha = D.somme.some(s => s && (s.carboidrati_g || s.grassi_g));
  const tot = D.somme.map(s => (s ? K.reduce((t, k) => t + (s[k[0]] ?? 0) * k[1], 0) : 0));
  const max = Math.max(1, ...tot);
  const passo = L / D.giorni.length,
    w = Math.min(22, Math.max(2, passo - 2));
  const giorniOk = D.somme.filter(s => !!s);
  const m = K.map(k => giorniOk.reduce((t, s) => t + (s![k[0]] ?? 0) * k[1], 0));
  const mt = m.reduce((s, x) => s + x, 0) || 1;
  const s = qui != null ? D.somme[qui] : null;
  const q = K.map((k, i) => (qui != null ? (s ? ((s[k[0]] ?? 0) * k[1]) / (tot[qui] || 1) : 0) : m[i] / mt));
  if (!ha)
    return (
      <Scheda larga t="Di che cosa è fatta l’energia">
        <Vuoto h={H}>Si riempie con i primi pasti</Vuoto>
      </Scheda>
    );
  return (
    <Scheda
      larga
      t="Di che cosa è fatta l’energia"
      dice={<small>{qui != null ? dataMedia(dataDi(D.giorni[qui])) : 'media del periodo'}</small>}>
      <div className="chiave">
        {K.map((k, i) => (
          <span key={k[0]}>
            <i className={k[2]} />
            {k[3]} <b>{n0(q[i] * 100)}%</b>
          </span>
        ))}
      </div>
      <div
        ref={r}
        className="tela"
        style={{ height: H }}
        onPointerMove={e => {
          if (e.pointerType !== 'mouse' && !e.buttons) return;
          const b = e.currentTarget.getBoundingClientRect();
          setQui(
            Math.max(0, Math.min(D.giorni.length - 1, Math.floor(((e.clientX - b.left) / b.width) * D.giorni.length))),
          );
        }}
        onPointerLeave={() => setQui(null)}
        onPointerCancel={() => setQui(null)}>
        {L > 0 && (
          <svg
            width={L}
            height={H}
            role="img"
            aria-label={`Energia media: ${K.map((k, i) => `${k[3]} ${n0((m[i] / mt) * 100)}%`).join(', ')}`}>
            {D.somme.map((x, i) => {
              if (!x || !tot[i]) return null;
              let y = H;
              return (
                <g key={D.giorni[i]} className={qui != null && qui !== i ? 'no' : ''}>
                  {K.map((k, j) => {
                    const h = (((x[k[0]] ?? 0) * k[1]) / max) * (H - 4);
                    y -= h;
                    return h > 0.5 ? (
                      <rect
                        key={k[0]}
                        x={passo * (i + 0.5) - w / 2}
                        y={y + (j < 2 ? 1 : 0)}
                        width={w}
                        height={Math.max(0.5, h - (j < 2 ? 1.6 : 0))}
                        rx={Math.min(3, w / 3)}
                        className={k[2]}
                        style={{ '--n': i } as React.CSSProperties}
                      />
                    ) : null;
                  })}
                </g>
              );
            })}
            <line x1="0" x2={L} y1={H - 0.5} y2={H - 0.5} className="base" />
          </svg>
        )}
      </div>
      <Date3 D={D} />
    </Scheda>
  );
}

interface Pezzo {
  nome: string;
  kcal: number;
  prot: number;
  volte: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Riquadri con area proporzionale, più vicini possibile al quadrato. */
function riquadri(v: Omit<Pezzo, 'x' | 'y' | 'w' | 'h'>[], W: number, H: number): Pezzo[] {
  const tot = v.reduce((s, x) => s + x.kcal, 0);
  if (!tot || !W) return [];
  const area = v.map(x => (x.kcal / tot) * W * H);
  const out: Pezzo[] = [];
  let x = 0,
    y = 0,
    w = W,
    h = H,
    i = 0;
  const peggio = (l: number[], lato: number) => {
    const s = l.reduce((a, b) => a + b, 0);
    return Math.max((lato * lato * Math.max(...l)) / (s * s), (s * s) / (lato * lato * Math.min(...l)));
  };
  while (i < v.length) {
    const lato = Math.min(w, h);
    let l = [area[i]],
      j = i + 1;
    while (j < v.length && peggio([...l, area[j]], lato) <= peggio(l, lato)) l.push(area[j++]);
    const s = l.reduce((a, b) => a + b, 0),
      sp = s / lato;
    let o = 0;
    l.forEach((q, k) => {
      const d = q / sp;
      out.push({ ...v[i + k], ...(w >= h ? { x, y: y + o, w: sp, h: d } : { x: x + o, y, w: d, h: sp }) });
      o += d;
    });
    if (w >= h) {
      x += sp;
      w -= sp;
    } else {
      y += sp;
      h -= sp;
    }
    i = j;
  }
  return out;
}
export function Mappa({ D }: { D: Dati }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const [s, setS] = useState<string | null>(null);
  const H = 250;
  const tutti = useMemo(() => {
    const m = new Map<string, { nome: string; kcal: number; prot: number; volte: number }>();
    for (const v of D.voci) {
      const c = m.get(v.alimento) ?? { nome: v.nome, kcal: 0, prot: 0, volte: 0 };
      c.kcal += valoreVoce(v, 'energia_kcal') ?? 0;
      c.prot += valoreVoce(v, 'proteine_g') ?? 0;
      c.volte++;
      m.set(v.alimento, c);
    }
    const l = [...m.values()].filter(x => x.kcal > 0).sort((x, y) => y.kcal - x.kcal);
    const coda = l.slice(13);
    return coda.length > 1
      ? [
          ...l.slice(0, 13),
          {
            nome: `Altri ${coda.length}`,
            kcal: coda.reduce((t, x) => t + x.kcal, 0),
            prot: coda.reduce((t, x) => t + x.prot, 0),
            volte: coda.reduce((t, x) => t + x.volte, 0),
          },
        ]
      : l;
  }, [D]);
  const tot = tutti.reduce((t, x) => t + x.kcal, 0);
  const q = riquadri(tutti, L, H);
  const c = tutti.find(x => x.nome === s);
  const den = (x: { prot: number; kcal: number }) => (x.kcal ? (x.prot / x.kcal) * 100 : 0);
  if (!tutti.length)
    return (
      <Scheda larga t="Da dove arrivano le calorie">
        <Vuoto h={H}>Si riempie con i primi pasti</Vuoto>
      </Scheda>
    );
  return (
    <Scheda
      larga
      t="Da dove arrivano le calorie"
      dice={
        c ? (
          <>
            {n0((c.kcal / tot) * 100)}%<small> {c.nome.split(',')[0]}</small>
          </>
        ) : (
          <small>tocca un riquadro</small>
        )
      }
      sotto={
        <span className="scala">
          poche proteine per caloria
          {[1, 2, 3, 4, 5].map(k => (
            <i key={k} className={`g${k}`} />
          ))}
          tante
        </span>
      }>
      <div ref={r} className="mappa" style={{ height: H }}>
        {q.map((x, i) => {
          const g = Math.max(1, gradino(den(x) / 15));
          return (
            <button
              key={x.nome}
              className={`g${g} ${s && s !== x.nome ? 'no' : ''}`}
              style={
                {
                  left: x.x,
                  top: x.y,
                  width: Math.max(0, x.w - 2),
                  height: Math.max(0, x.h - 2),
                  '--n': i,
                } as React.CSSProperties
              }
              onClick={() => {
                vibra(5);
                setS(s === x.nome ? null : x.nome);
              }}
              aria-label={`${x.nome}: ${n0((x.kcal / tot) * 100)}% delle calorie, ${n1(den(x))} g di proteine ogni 100 kcal`}>
              {x.w > 62 && x.h > 34 && (
                <span
                  style={{
                    // Una parola lunga rimpicciolisce, non si spezza.
                    fontSize: Math.max(
                      10,
                      Math.min(
                        14,
                        (x.w - 20) /
                          (0.66 *
                            Math.max(
                              ...x.nome
                                .split(',')[0]
                                .split(' ')
                                .map(q => q.length),
                            )),
                      ),
                    ),
                    WebkitLineClamp: Math.max(1, Math.floor((x.h - 18 - (x.w > 48 && x.h > 56 ? 22 : 0)) / 17)),
                  }}>
                  {x.nome.split(',')[0]}
                </span>
              )}
              {x.w > 48 && x.h > 56 && <b>{n0((x.kcal / tot) * 100)}%</b>}
            </button>
          );
        })}
      </div>
      {c && (
        <p className="dettaglio">
          {c.nome}: {kcal(c.kcal)} kcal in {c.volte} {c.volte === 1 ? 'volta' : 'volte'}, {n1(den(c))} g di proteine
          ogni 100 kcal.
        </p>
      )}
    </Scheda>
  );
}

/** Ogni alimento per quante calorie e quante proteine ha: in alto a sinistra stanno quelli che convengono per le proteine. */
export function Nuvola({ D, apri }: { D: Dati; apri: (id: string) => void }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const [s, setS] = useState<string | null>(null);
  const H = 240,
    B = 26,
    sx = 26;
  const v = useMemo(() => {
    const m = new Map<string, { id: string; nome: string; e: number; p: number; n: number }>();
    for (const x of D.voci) {
      if (x.per100.energia_kcal == null || x.per100.proteine_g == null) continue;
      const c = m.get(x.alimento);
      if (c) c.n++;
      else m.set(x.alimento, { id: x.alimento, nome: x.nome, e: x.per100.energia_kcal, p: x.per100.proteine_g, n: 1 });
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [D]);
  const mx = Math.max(400, ...v.map(q => q.e)),
    my = Math.max(20, ...v.map(q => q.p)) * 1.1;
  const x = (e: number) => sx + Math.sqrt(e / mx) * (L - sx - 12),
    y = (p: number) => H - B - (p / my) * (H - B - 12);
  const R = (n: number) => Math.min(17, 5 + Math.sqrt(n) * 2.6);
  const c = v.find(q => q.id === s); // I nomi solo dove c'è posto: prima quelli che rendono di più, poi i più mangiati, mai uno sopra l'altro.
  const posto = (q: (typeof v)[number]) => {
    const dx = x(q.e) > L * 0.62,
      w = q.nome.split(',')[0].length * 7.4,
      x0 = dx ? x(q.e) - R(q.n) - 5 - w : x(q.e) + R(q.n) + 5;
    return { x0, x1: x0 + w, y: y(q.p) };
  };
  const etichette = new Set<string>();
  const presi: { x0: number; x1: number; y: number }[] = [];
  if (L)
    for (const q of [
      ...v
        .slice()
        .sort((a, b) => b.p / Math.max(30, b.e) - a.p / Math.max(30, a.e))
        .slice(0, 4),
      ...v.slice(0, 5),
    ]) {
      const b = posto(q);
      if (
        etichette.has(q.id) ||
        b.x0 < sx ||
        b.x1 > L ||
        presi.some(z => Math.abs(z.y - b.y) < 17 && b.x0 < z.x1 + 6 && b.x1 > z.x0 - 6)
      )
        continue;
      etichette.add(q.id);
      presi.push(b);
    }
  if (v.length < 2)
    return (
      <Scheda larga t="Quanto rende ogni alimento">
        <Vuoto h={H}>Si riempie con i primi pasti</Vuoto>
      </Scheda>
    );
  return (
    <Scheda
      larga
      t="Quanto rende ogni alimento"
      dice={
        c ? (
          <>
            {n1(c.p)} g<small> {c.nome.split(',')[0]}</small>
          </>
        ) : (
          <small>tocca un punto</small>
        )
      }
      sotto="Valori per 100 g. In alto a sinistra: tante proteine, poche calorie. Più grande, più spesso lo mangi.">
      <div
        ref={r}
        className="tela-libera"
        style={{ height: H }}
        onPointerDown={e => {
          const b = e.currentTarget.getBoundingClientRect(),
            px = e.clientX - b.left,
            py = e.clientY - b.top;
          const t = v.map(q => ({ q, d: Math.hypot(x(q.e) - px, y(q.p) - py) })).sort((a, z) => a.d - z.d)[0];
          setS(t && t.d < 30 ? t.q.id : null);
          if (t && t.d < 30) vibra(5);
        }}>
        {L > 0 && (
          <svg width={L} height={H} role="img" aria-label="Alimenti per calorie e proteine">
            {[0, 10, 20, 30]
              .filter(p => p < my)
              .map(p => (
                <g key={p}>
                  <line x1={sx} x2={L} y1={y(p)} y2={y(p)} className="base" />
                  <text x="0" y={y(p) + 4} className="t">
                    {p} g
                  </text>
                </g>
              ))}
            {[50, 150, 300, 600]
              .filter(e => e < mx)
              .map(e => (
                <text key={e} x={x(e)} y={H - 6} className="t" textAnchor="middle">
                  {e}
                </text>
              ))}
            <text x={L} y={H - 6} className="t" textAnchor="end">
              kcal
            </text>
            {v
              .slice()
              .reverse()
              .map((q, i) => (
                <circle
                  key={q.id}
                  cx={x(q.e)}
                  cy={y(q.p)}
                  r={R(q.n)}
                  className={`bolla ${s === q.id ? 'si' : s ? 'no' : ''}`}
                  style={{ '--n': i } as React.CSSProperties}
                />
              ))}
            {v
              .filter(q => (s ? q.id === s : etichette.has(q.id)))
              .map(q => {
                const dx = x(q.e) > L * 0.62;
                return (
                  <text
                    key={q.id}
                    x={x(q.e) + (dx ? -R(q.n) - 5 : R(q.n) + 5)}
                    y={y(q.p) + 4}
                    textAnchor={dx ? 'end' : 'start'}
                    className="et">
                    {q.nome.split(',')[0]}
                  </text>
                );
              })}
          </svg>
        )}
      </div>
      {c && (
        <p className="dettaglio">
          {c.nome}: {n0(c.e)} kcal e {n1(c.p)} g di proteine per 100 g.{' '}
          <button className="link" onClick={() => apri(c.id)}>
            Apri
          </button>
        </p>
      )}
    </Scheda>
  );
}

/** Nutrienti per giorno: una colonna per ogni giorno registrato. */
export function Trama({ D, prot }: { D: Dati; prot: number }) {
  const [s, setS] = useState<[number, number] | null>(null);
  const K = [
    { k: 'proteine_g' as const, nome: 'Proteine', u: 'g', rif: prot },
    ...NUTRIENTI.filter(n => n.rif && n.k !== 'sodio_mg').map(n => ({
      k: n.k,
      nome: n.nome.replace('Vitamina', 'Vit.'),
      u: n.u as string,
      rif: n.rif as number,
    })),
  ];
  const col = D.somme
    .map((v, i) => ({ v, g: D.giorni[i] }))
    .filter(x => !!x.v)
    .slice(-31);
  const c = s && col[s[1]] ? { n: K[s[0]], v: col[s[1]].v![K[s[0]].k], g: col[s[1]].g } : null;
  if (!col.length)
    return (
      <Scheda larga t="Nutrienti, giorno per giorno">
        <Vuoto h={200}>Si riempie con i primi pasti</Vuoto>
      </Scheda>
    );
  return (
    <Scheda
      larga
      t="Nutrienti, giorno per giorno"
      dice={
        c ? (
          <>
            {n1(c.v)} {c.n.u}
            <small>
              {' '}
              {c.n.nome}, {dataBreve(dataDi(c.g))}
            </small>
          </>
        ) : (
          <small>tocca una casella</small>
        )
      }
      sotto={
        <span className="scala">
          poco
          {[1, 2, 3, 4, 5].map(k => (
            <i key={k} className={`g${k}`} />
          ))}
          riferimento raggiunto
        </span>
      }>
      <div className="trama" style={{ '--c': col.length } as React.CSSProperties}>
        {K.map((n, i) => (
          <div key={n.k} className="fila-t">
            <span>{n.nome}</span>
            {col.map((d, j) => {
              const v = d.v![n.k];
              return (
                <button
                  key={d.g}
                  tabIndex={-1}
                  className={`${v == null ? 'ignoto' : `g${Math.max(1, gradino(v / n.rif))}`} ${s?.[0] === i && s[1] === j ? 'scelto' : ''}`}
                  style={{ '--n': j } as React.CSSProperties}
                  onClick={() => {
                    vibra(4);
                    setS([i, j]);
                  }}
                  aria-label={`${n.nome}, ${dataMedia(dataDi(d.g))}: ${v == null ? 'non noto' : `${n1(v)} di ${n0(n.rif)} ${n.u}`}`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="estremi">
        <span>{dataBreve(dataDi(col[0].g))}</span>
        {col.length > 1 && <span>{dataBreve(dataDi(col.at(-1)!.g))}</span>}
      </div>
    </Scheda>
  );
}

/** Quante proteine porta ogni pasto: un punto per pasto, la tacca è il valore di mezzo. */
export function PerPasto({ D }: { D: Dati }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const R = 34,
    sx = 82;
  const g = MOMENTI.map(m => ({
    m,
    v: D.pasti
      .flat()
      .filter(p => p.momento === m)
      .map(p => p.voci.reduce((s, x) => s + (valoreVoce(x, 'proteine_g') ?? 0), 0))
      .sort((a, b) => a - b),
  }));
  const max = Math.max(30, ...g.flatMap(x => x.v)) * 1.05;
  const x = (p: number) => sx + (p / max) * (L - sx - 40);
  if (!g.some(q => q.v.length))
    return (
      <Scheda larga t="Proteine in ogni pasto">
        <Vuoto h={R * 4}>Si riempie con i primi pasti</Vuoto>
      </Scheda>
    );
  return (
    <Scheda larga t="Proteine in ogni pasto" sotto="Un punto per pasto. La tacca è il pasto di mezzo, col suo valore.">
      <div ref={r}>
        {L > 0 && (
          <svg
            width={L}
            height={R * 4}
            role="img"
            aria-label={g
              .filter(q => q.v.length)
              .map(q => `${q.m}: mediana ${n0(q.v[q.v.length >> 1])} g`)
              .join(', ')}>
            {g.map((q, i) => {
              const y = R * (i + 0.5),
                med = q.v.length ? q.v[q.v.length >> 1] : null;
              return (
                <g key={q.m}>
                  <text x="0" y={y + 5} className="et">
                    {maiusc(tn(q.m))}
                  </text>
                  <line x1={sx} x2={L - 40} y1={y} y2={y} className="base" />
                  {q.v.map((p, j) => (
                    <circle
                      key={j}
                      cx={x(p)}
                      cy={y}
                      r="6"
                      className="velato"
                      style={{ '--n': j } as React.CSSProperties}
                    />
                  ))}
                  {med != null ? (
                    <>
                      <line x1={x(med)} x2={x(med)} y1={y - 11} y2={y + 11} className="tacca" />
                      <text x={L} y={y + 5} textAnchor="end" className="et">
                        {n0(med)} g
                      </text>
                    </>
                  ) : (
                    <text x={L} y={y + 5} textAnchor="end" className="t">
                      –
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </Scheda>
  );
}

/** Le ventiquattro ore: quanto è lungo un raggio dice quante calorie arrivano a quell'ora. */
export function Orologio({ D }: { D: Dati }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const [s, setS] = useState<number | null>(null);
  const S = Math.min(L, 330),
    C = S / 2,
    r0 = S * 0.17,
    r1 = S * 0.4;
  const k = Array(24).fill(0) as number[];
  const n = Array(24).fill(0) as number[];
  for (const p of D.pasti.flat()) {
    const h = Math.floor(ore(p.ora));
    k[h] += p.voci.reduce((t, v) => t + (valoreVoce(v, 'energia_kcal') ?? 0), 0);
    n[h]++;
  }
  const max = Math.max(1, ...k),
    tot = k.reduce((t, x) => t + x, 0);
  const P = (a: number, q: number) => [C + Math.sin(a) * q, C - Math.cos(a) * q];
  const T = Math.PI * 2;
  const picco = k.indexOf(max);
  const spicchio = (h: number, q: number) => {
    const a0 = (h / 24) * T + 0.022,
      a1 = ((h + 1) / 24) * T - 0.022;
    const [x0, y0] = P(a0, r0),
      [x1, y1] = P(a0, q),
      [x2, y2] = P(a1, q),
      [x3, y3] = P(a1, r0);
    return `M${x0},${y0}L${x1},${y1}A${q},${q} 0 0 1 ${x2},${y2}L${x3},${y3}A${r0},${r0} 0 0 0 ${x0},${y0}Z`;
  };
  if (!tot)
    return (
      <Scheda larga t="L’orologio dei pasti">
        <Vuoto h={260}>Si riempie con i primi pasti</Vuoto>
      </Scheda>
    );
  const h = s ?? picco;
  return (
    <Scheda
      larga
      t="L’orologio dei pasti"
      dice={
        <>
          {n0((k[h] / tot) * 100)}%
          <small>
            {' '}
            fra le {h} e le {h + 1}
          </small>
        </>
      }
      sotto={
        <>
          Raggio: calorie arrivate in quell’ora.
          {D.dosi.length ? (
            <span className="chiave una">
              <span>
                <i className="c-caffe" />
                caffeina
              </span>
            </span>
          ) : null}
        </>
      }>
      <div ref={r} className="centro">
        {S > 0 && (
          <svg
            width={S}
            height={S}
            className="orologio"
            role="img"
            aria-label={`L’ora con più calorie è fra le ${picco} e le ${picco + 1}`}>
            {[0.5, 1].map(q => (
              <circle key={q} cx={C} cy={C} r={r0 + (r1 - r0) * q} className="anello" />
            ))}
            {k.map((q, i) => (
              <path
                key={i}
                d={spicchio(i, q ? r0 + 5 + (r1 - r0 - 5) * Math.sqrt(q / max) : r0 + 2.5)}
                className={`${q ? 'raggio' : 'spento'} ${s === i ? 'si' : s != null && q ? 'no' : ''}`}
                style={{ '--n': i, transformOrigin: `${C}px ${C}px` } as React.CSSProperties}
                onClick={() => {
                  vibra(5);
                  setS(s === i ? null : i);
                }}
              />
            ))}
            {D.dosi.map((d, i) => {
              const [x, y] = P((d.h / 24) * T, r1 + S * 0.035);
              return <circle key={i} cx={x} cy={y} r="3.6" className="dose" />;
            })}
            {[0, 6, 12, 18].map(o => {
              const [x, y] = P((o / 24) * T, S * 0.475);
              return (
                <text key={o} x={x} y={y + 5} textAnchor="middle" className="et">
                  {o}
                </text>
              );
            })}
            <text x={C} y={C + 2} textAnchor="middle" className="cuore">
              {n0(D.pasti.flat().length)}
            </text>
            <text x={C} y={C + 19} textAnchor="middle" className="t">
              pasti
            </text>
          </svg>
        )}
      </div>
    </Scheda>
  );
}

/** A che ora mangi e bevi caffè: i giorni in orizzontale, le ore in verticale. */
export function Orari({ D, mira, cosa }: { D: Dati; mira: Mira; cosa: 'pasti' | 'caffe' }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const { qui, setQui } = mira;
  const H = 178,
    sx = 24;
  const N = D.giorni.length,
    passo = (L - sx) / N;
  const da0 = Math.min(
    5,
    ...(cosa === 'pasti' ? D.pasti.flat().map(p => Math.floor(ore(p.ora))) : D.dosi.map(d => Math.floor(d.h))),
  );
  const da = da0;
  const y = (h: number) => 6 + ((Math.max(da, h) - da) / (24 - da)) * (H - 14);
  const x = (i: number) => sx + passo * (i + 0.5);
  const P =
    cosa === 'pasti'
      ? D.pasti.map(l =>
          l.map(p => ({ h: ore(p.ora), q: p.voci.reduce((t, v) => t + (valoreVoce(v, 'energia_kcal') ?? 0), 0) })),
        )
      : D.giorni.map((_, i) => D.dosi.filter(d => d.i === i).map(d => ({ h: d.h, q: d.mg })));
  const max = Math.max(1, ...P.flat().map(p => p.q));
  const nome = cosa === 'pasti' ? 'A che ora mangi' : 'Orari della caffeina';
  const hm = (h: number) =>
    `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
  const l = qui != null ? P[qui] : null;
  if (!P.flat().length)
    return (
      <Scheda larga t={nome}>
        <Vuoto h={H}>{cosa === 'pasti' ? 'Si riempie con i primi pasti' : 'Si riempie col primo caffè'}</Vuoto>
      </Scheda>
    );
  const ultime = P.map(p => (p.length ? Math.max(...p.map(z => z.h)) : null))
    .filter((q): q is number => q != null)
    .sort((a, b) => a - b);
  return (
    <Scheda
      larga
      t={nome}
      className={cosa === 'caffe' ? 't-caffe' : 't-cibo'}
      dice={
        l ? (
          <>
            <small>{dataBreve(dataDi(D.giorni[qui!]))} </small>
            {l.length ? `${hm(Math.min(...l.map(p => p.h)))} – ${hm(Math.max(...l.map(p => p.h)))}` : 'niente'}
          </>
        ) : (
          <>
            {hm(ultime[ultime.length >> 1])}
            <small> l’ultimo</small>
          </>
        )
      }
      sotto={
        cosa === 'pasti'
          ? 'Il punto è un pasto, più grande se porta più calorie. La barra va dal primo all’ultimo. In alto, l’ora tipica dell’ultimo.'
          : 'Il punto è una dose, più grande se porta più caffeina. In alto, l’ora tipica dell’ultima.'
      }>
      <div
        ref={r}
        className="tela"
        style={{ height: H }}
        onPointerMove={e => {
          if (e.pointerType !== 'mouse' && !e.buttons) return;
          const b = e.currentTarget.getBoundingClientRect();
          setQui(Math.max(0, Math.min(N - 1, Math.floor((e.clientX - b.left - sx) / passo))));
        }}
        onPointerLeave={() => setQui(null)}
        onPointerCancel={() => setQui(null)}>
        {L > 0 && (
          <svg width={L} height={H} role="img" aria-label={nome}>
            {(da < 4 ? [0, 6, 12, 18, 24] : [6, 12, 18, 24]).map(h => (
              <g key={h}>
                <line x1={sx} x2={L} y1={y(h)} y2={y(h)} className="base" />
                <text x="0" y={y(h) + 4} className="t">
                  {h}
                </text>
              </g>
            ))}
            {P.map((p, i) =>
              p.length ? (
                <g key={i} className={qui != null && qui !== i ? 'no' : ''}>
                  {cosa === 'pasti' && p.length > 1 && (
                    <line
                      x1={x(i)}
                      x2={x(i)}
                      y1={y(Math.min(...p.map(q => q.h)))}
                      y2={y(Math.max(...p.map(q => q.h)))}
                      className="arco"
                      style={{ strokeWidth: Math.max(2, Math.min(8, passo * 0.5)) }}
                    />
                  )}
                  {p.map((q, j) => (
                    <circle
                      key={j}
                      cx={x(i)}
                      cy={y(q.h)}
                      r={Math.max(2, Math.min(9, passo * 0.75) * Math.sqrt(0.25 + 0.75 * (q.q / max)))}
                      className="punto-o"
                      style={{ '--n': i } as React.CSSProperties}
                    />
                  ))}
                </g>
              ) : null,
            )}
          </svg>
        )}
      </div>
      <Date3 D={D} sx={sx} />
    </Scheda>
  );
}

const FASE = { p: 'Profondo', r: 'REM', l: 'Leggero', s: 'Sveglio' } as const;
const inOre = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`;
const orario = (h: number) => {
  const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const mediana = (l: number[]) => l.slice().sort((a, b) => a - b)[l.length >> 1];
/** Le notti in verticale, dalla sera al risveglio, con le fasi dentro. */
export function Notti({ D, mira, vuoto }: { D: Dati; mira: Mira; vuoto: string }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const { qui, setQui } = mira;
  const H = 200,
    sx = 24;
  const N = D.giorni.length,
    passo = (L - sx) / N,
    w = Math.min(20, Math.max(2, passo - 2));
  const x = (i: number) => sx + passo * (i + 0.5) - w / 2;
  const notti = D.band
    .map((b, i) => {
      if (!b?.sonno_da || !b.fasi) return null;
      const h = ore(b.sonno_da);
      let t = h > 15 ? h - 24 : h;
      const da = t;
      const f = leggiFasi(b.fasi).map(z => {
        const q = { ...z, da: t };
        t += z.min / 60;
        return q;
      });
      return { i, da, a: t, f, dorme: b.sonno_min ?? 0 };
    })
    .filter(q => !!q);
  // L'ultimo pasto e l'ultima caffeina della sera prima: si vede quanto sono vicini al sonno.
  const sera = notti.map(q => {
    const g = q.i - 1;
    const m = g >= 0 ? D.pasti[g].map(p => ore(p.ora)).filter(h => h >= 16) : [];
    const c = D.dosi.filter(d => d.i === g && d.h >= 12).map(d => d.h);
    return { i: q.i, pasto: m.length ? Math.max(...m) - 24 : null, caffe: c.length ? Math.max(...c) - 24 : null };
  });
  if (!notti.length)
    return (
      <Scheda larga t="Le tue notti">
        <Vuoto h={H}>{vuoto}</Vuoto>
      </Scheda>
    );
  const su = Math.floor(Math.min(0, ...notti.map(q => q.da), ...sera.flatMap(q => [q.pasto ?? 0, q.caffe ?? 0]))),
    giu = Math.ceil(Math.max(8, ...notti.map(q => q.a)));
  const y = (h: number) => 4 + ((h - su) / (giu - su)) * (H - 10);
  const c = notti.find(q => q.i === qui);
  const quali = c ? [c] : notti;
  const min = (k: string) =>
    quali.reduce((s, q) => s + q.f.filter(z => z.f === k).reduce((t, z) => t + z.min, 0), 0) / quali.length;
  return (
    <Scheda
      larga
      t="Le tue notti"
      className="t-notte"
      dice={
        qui != null && !c ? (
          <>
            <small>nessun dato {dataBreve(dataDi(D.giorni[qui]))}</small>
          </>
        ) : c ? (
          <>
            {orario(c.da)} – {orario(c.a)}
            <small> {dataBreve(dataDi(D.giorni[c.i]))}</small>
          </>
        ) : (
          <>
            {orario(mediana(notti.map(q => q.da)))} – {orario(mediana(notti.map(q => q.a)))}
            <small> di solito</small>
          </>
        )
      }
      sotto={
        c
          ? undefined
          : `${notti.length} ${notti.length === 1 ? 'notte registrata' : 'notti registrate'}, in media ${inOre(notti.reduce((s, q) => s + q.dorme, 0) / notti.length)} di sonno. Accanto a ogni fase, quanto dura in una notte.`
      }>
      <div className="chiave">
        {(['p', 'r', 'l', 's'] as const).map(k => (
          <span key={k}>
            <i className={`f-${k}`} />
            {FASE[k]} <b>{min(k) < 60 ? `${n0(min(k))} min` : inOre(min(k))}</b>
          </span>
        ))}
      </div>
      <div
        ref={r}
        className="tela"
        style={{ height: H }}
        onPointerDown={e => {
          const b = e.currentTarget.getBoundingClientRect();
          setQui(Math.max(0, Math.min(N - 1, Math.floor((e.clientX - b.left - sx) / passo))));
        }}
        onPointerMove={e => {
          if (e.pointerType !== 'mouse' && !e.buttons) return;
          const b = e.currentTarget.getBoundingClientRect();
          setQui(Math.max(0, Math.min(N - 1, Math.floor((e.clientX - b.left - sx) / passo))));
        }}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') setQui(null);
        }}
        onPointerLeave={() => setQui(null)}
        onPointerCancel={() => setQui(null)}>
        {L > 0 && (
          <svg
            width={L}
            height={H}
            role="img"
            aria-label={`${notti.length} notti, di solito dalle ${orario(mediana(notti.map(q => q.da)))} alle ${orario(mediana(notti.map(q => q.a)))}`}>
            {Array.from({ length: giu - su + 1 }, (_, k) => su + k)
              .filter(h => h % 3 === 0)
              .map(h => (
                <g key={h}>
                  <line x1={sx} x2={L} y1={y(h)} y2={y(h)} className="base" />
                  <text x="0" y={y(h) + 4} className="t">
                    {(h + 24) % 24}
                  </text>
                </g>
              ))}
            {notti.map(q => (
              <g
                key={q.i}
                className={`notte ${qui != null && qui !== q.i ? 'no' : ''}`}
                style={{ '--n': q.i } as React.CSSProperties}>
                {q.f.map((z, k) => (
                  <rect
                    key={k}
                    x={x(q.i)}
                    width={w}
                    y={y(z.da)}
                    height={(z.min / 60) * ((H - 10) / (giu - su)) + 0.3}
                    className={`f-${z.f}`}
                  />
                ))}
              </g>
            ))}
            {sera.map(q => (
              <g key={`s${q.i}`} className={qui != null && qui !== q.i ? 'no' : ''}>
                {q.pasto != null && (
                  <circle cx={x(q.i) + w / 2} cy={y(q.pasto)} r={Math.max(3, Math.min(5, w / 2))} className="p-cibo" />
                )}
                {q.caffe != null && (
                  <circle cx={x(q.i) + w / 2} cy={y(q.caffe)} r={Math.max(3, Math.min(5, w / 2))} className="p-caffe" />
                )}
              </g>
            ))}
          </svg>
        )}
      </div>
      <Date3 D={D} sx={sx} />
      {sera.some(q => q.pasto != null || q.caffe != null) && (
        <div className="chiave sotto">
          <span>
            <i className="m1" />
            ultimo pasto
          </span>
          <span>
            <i className="c-caffe" />
            ultima caffeina
          </span>
        </div>
      )}
    </Scheda>
  );
}

const SOGLIE = [60, 70, 80, 95];
const livello = (b: number) => 1 + SOGLIE.filter(s => b >= s).length;
/** Il battito medio di ogni ora: le colonne sono i giorni, le righe le ventiquattro ore. */
export function Battito({ D, mira, vuoto }: { D: Dati; mira: Mira; vuoto: string }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const { qui, setQui } = mira;
  const [ora, setOra] = useState<number | null>(null);
  const sx = 24,
    p = 8,
    H = p * 24;
  const N = D.giorni.length,
    passo = (L - sx) / N,
    w = Math.max(2, Math.min(20, passo - 1.5));
  const ha = D.band.some(b => b?.battito_ore);
  if (!ha)
    return (
      <Scheda larga t="Battito ora per ora">
        <Vuoto h={H}>{vuoto}</Vuoto>
      </Scheda>
    );
  const medie = Array.from({ length: 24 }, (_, h) => {
    const l = D.band.map(b => b?.battito_ore?.[h]).filter((q): q is number => q != null);
    return l.length ? l.reduce((s, q) => s + q, 0) / l.length : Infinity;
  });
  const calma = medie.indexOf(Math.min(...medie));
  const b = qui != null && ora != null ? D.band[qui]?.battito_ore?.[ora] : null;
  const muovi = (e: React.PointerEvent) => {
    const q = e.currentTarget.getBoundingClientRect();
    setQui(Math.max(0, Math.min(N - 1, Math.floor((e.clientX - q.left - sx) / passo))));
    setOra(Math.max(0, Math.min(23, Math.floor((e.clientY - q.top) / p))));
  };
  const via = () => {
    setQui(null);
    setOra(null);
  };
  return (
    <Scheda
      larga
      t="Battito ora per ora"
      className="t-cuore"
      dice={
        qui != null && ora != null ? (
          <>
            {b == null ? <small>nessun dato</small> : <>{b} bpm</>}
            <small>
              {' '}
              {dataBreve(dataDi(D.giorni[qui]))}, ore {ora}
            </small>
          </>
        ) : (
          <>
            {n0(medie[calma])} bpm<small> alle {calma}</small>
          </>
        )
      }
      sotto={
        <>
          In alto, l’ora più calma.
          <span className="scala">
            meno di 60
            {[1, 2, 3, 4, 5].map(k => (
              <i key={k} className={`b${k}`} />
            ))}
            95 battiti o più
          </span>
        </>
      }>
      <div
        ref={r}
        className="tela"
        style={{ height: H }}
        onPointerDown={muovi}
        onPointerMove={e => {
          if (e.pointerType === 'mouse' || e.buttons) muovi(e);
        }}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') via();
        }}
        onPointerLeave={via}
        onPointerCancel={via}>
        {L > 0 && (
          <svg
            width={L}
            height={H}
            role="img"
            aria-label={`Battito medio per ora: il minimo è alle ${calma}, ${n0(medie[calma])} battiti`}>
            {[0, 6, 12, 18].map(h => (
              <text key={h} x="0" y={h * p + 10} className="t">
                {h}
              </text>
            ))}
            {D.band.map((g, i) =>
              g?.battito_ore ? (
                <g key={i} className="colonna" style={{ '--n': i } as React.CSSProperties}>
                  {g.battito_ore.map((q, h) =>
                    q == null ? null : (
                      <rect
                        key={h}
                        x={sx + passo * (i + 0.5) - w / 2}
                        y={h * p}
                        width={w}
                        height={p - 1.5}
                        rx={Math.min(2, w / 3)}
                        className={`b${livello(q)} ${qui === i && ora === h ? 'preso' : ''}`}
                      />
                    ),
                  )}
                </g>
              ) : null,
            )}
          </svg>
        )}
      </div>
      <Date3 D={D} sx={sx} />
    </Scheda>
  );
}
/** Quando ti muovi e quando mangi, sulla stessa giornata: sopra i passi, sotto le calorie. */
export function Specchio({ D, vuoto }: { D: Dati; vuoto: string }) {
  const [r, L] = useLarghezza<HTMLDivElement>();
  const [h, setH] = useState<number | null>(null);
  const H = 190,
    M = H / 2;
  const gp = D.band.filter(b => b?.passi_ore && !pocoPortata(b));
  const gm = D.pasti.filter((l, i) => l.length && D.completi[i]);
  const passi = Array.from({ length: 24 }, (_, i) => gp.reduce((s, b) => s + b!.passi_ore![i], 0) / (gp.length || 1));
  const cibo = Array<number>(24).fill(0);
  for (const p of (gm.length ? gm : D.pasti).flat())
    cibo[Math.floor(ore(p.ora))] +=
      p.voci.reduce((s, v) => s + (valoreVoce(v, 'energia_kcal') ?? 0), 0) /
      (gm.length || D.pasti.filter(l => l.length).length || 1);
  if (!gp.length && !cibo.some(x => x))
    return (
      <Scheda larga t="Quando ti muovi, quando mangi">
        <Vuoto h={H}>{vuoto}</Vuoto>
      </Scheda>
    );
  const mp = Math.max(1, ...passi),
    mc = Math.max(1, ...cibo),
    passo = L / 24,
    w = Math.max(3, passo - 3);
  const tocca = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    const i = Math.max(0, Math.min(23, Math.floor(((e.clientX - b.left) / b.width) * 24)));
    if (i !== h) {
      vibra(4);
      setH(i);
    }
  };
  const barra = (i: number, q: number, su: boolean) => {
    const a = q * (M - 14);
    if (a < 0.8) return null;
    const x = passo * i + (passo - w) / 2,
      R = Math.min(4, w / 2, a),
      y0 = su ? M - 9 : M + 9,
      y1 = su ? y0 - a : y0 + a,
      v = su ? 1 : -1;
    return (
      <path
        key={`${su}${i}`}
        className={`${su ? 'su' : 'giu'} ${h === i ? 'si' : h != null ? 'no' : ''}`}
        style={{ '--n': i } as React.CSSProperties}
        d={`M${x},${y0}V${y1 + R * v}Q${x},${y1} ${x + R},${y1}H${x + w - R}Q${x + w},${y1} ${x + w},${y1 + R * v}V${y0}Z`}
      />
    );
  };
  return (
    <Scheda
      larga
      t="Quando ti muovi, quando mangi"
      className="specchio"
      dice={
        h != null ? (
          <>
            <small>
              fra le {h} e le {h + 1}{' '}
            </small>
            {n0(passi[h])}
            <small> passi, </small>
            {kcal(cibo[h])}
            <small> kcal</small>
          </>
        ) : (
          <small>tocca un’ora</small>
        )
      }
      sotto={`In media, ora per ora: passi su ${gp.length} ${gp.length === 1 ? 'giorno' : 'giorni'}, cibo su ${gm.length || D.pasti.filter(l => l.length).length}.`}>
      <div className="chiave">
        <span>
          <i className="c-moto" />
          Passi
        </span>
        <span>
          <i className="m1" />
          Calorie mangiate
        </span>
      </div>
      <div
        ref={r}
        className="tela"
        style={{ height: H }}
        onPointerDown={tocca}
        onPointerMove={e => {
          if (e.pointerType === 'mouse' || e.buttons) tocca(e);
        }}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') setH(null);
        }}
        onPointerLeave={() => setH(null)}
        onPointerCancel={() => setH(null)}>
        {L > 0 && (
          <svg width={L} height={H} role="img" aria-label="Passi e calorie mangiate per ogni ora">
            {passi.map((q, i) => barra(i, q / mp, true))}
            {cibo.map((q, i) => barra(i, q / mc, false))}
            {[0, 6, 12, 18, 23].map(o => (
              <text key={o} x={passo * (o + 0.5)} y={M + 4} textAnchor="middle" className="t">
                {o}
              </text>
            ))}
          </svg>
        )}
      </div>
    </Scheda>
  );
}

/** Cibo, movimento e sonno si muovono insieme? Due gruppi di giorni a confronto, solo se ce ne sono abbastanza. */
export function Confronti({ a, giorni }: { a: Archivio; giorni: string[] }) {
  const l = useMemo(() => confronti(a, giorni), [a.righe.size, giorni]);
  const dice = (v: number, u: string) =>
    u === 'kcal' ? `${kcal(v)} kcal` : `${Math.floor(v)} h ${String(Math.round((v % 1) * 60)).padStart(2, '0')}`;
  return (
    <Scheda larga t="Si influenzano?">
      {l.map(c => (
        <div key={c.nome} className="confronto">
          <h4>{c.nome}</h4>
          {c.lati ? (
            c.lati.map((x, i) => (
              <div className="striscia" key={x.dice}>
                <span>
                  {x.dice}
                  <small> {x.n} giorni</small>
                </span>
                <span className={`barra ${i ? '' : 'forte'}`} aria-hidden>
                  <i style={{ transform: `scaleX(${x.v / Math.max(...c.lati!.map(y => y.v))})` }} />
                </span>
                <b>{dice(x.v, c.u)}</b>
              </div>
            ))
          ) : (
            <p className="dettaglio">{c.manca}</p>
          )}
        </div>
      ))}
    </Scheda>
  );
}
export const parziali = (D: Dati) => D.band.map(pocoPortata);

/** Il giorno medio della settimana. */
export function Settimana({ D, rif }: { D: Dati; rif: number }) {
  const [k, setK] = useState<'proteine_g' | 'energia_kcal'>('proteine_g');
  const g = Array.from({ length: 7 }, (_, d) =>
    D.somme.filter((s, i) => s && (dataDi(D.giorni[i]).getDay() + 6) % 7 === d).map(s => s![k] ?? 0),
  );
  const m = g.map(l => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null));
  const max = Math.max(1, ...m.map(x => x ?? 0));
  const ha = m.some(x => x != null);
  void rif;
  return (
    <Scheda
      t="Giorni della settimana"
      larga
      dice={
        <span className="segmenti piccoli" role="tablist">
          <button role="tab" aria-selected={k === 'proteine_g'} onClick={() => setK('proteine_g')}>
            Proteine
          </button>
          <button role="tab" aria-selected={k === 'energia_kcal'} onClick={() => setK('energia_kcal')}>
            Energia
          </button>
        </span>
      }>
      {ha ? (
        <div className="sette">
          {m.map((x, i) => (
            <div key={i}>
              <b>{x == null ? '' : k === 'energia_kcal' ? kcal(x) : n0(x)}</b>
              <i style={{ height: `${x == null ? 0 : (x / max) * 92}px` }} className={x === max ? 'max' : ''} />
              <span>{['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'][i]}</span>
              <small>{g[i].length || ''}</small>
            </div>
          ))}
        </div>
      ) : (
        <Vuoto h={130}>Si riempie con i primi pasti</Vuoto>
      )}
      {ha && (
        <small className="nota-c">
          {k === 'proteine_g' ? 'Grammi in media.' : 'kcal in media.'} Il numero piccolo dice su quanti giorni.
        </small>
      )}
    </Scheda>
  );
}

const SICURE: [Voce['come'][], string][] = [
  [['etichetta'], 'dall’etichetta'],
  [['detta', 'corretta'], 'dette o corrette da te'],
  [['abituale'], 'porzione solita'],
  [['foto'], 'viste in foto'],
  [['stimata'], 'stimate'],
];
/** Quanto ci si può fidare dei numeri: quante calorie vengono da quantità vere e quante da stime. */
export function Sicurezza({ D }: { D: Dati }) {
  const q = SICURE.map(([c, nome], i) => ({
    nome,
    g: 5 - i,
    k: D.voci.filter(v => c.includes(v.come)).reduce((s, v) => s + (valoreVoce(v, 'energia_kcal') ?? 0), 0),
  })).filter(x => x.k > 0);
  const tot = q.reduce((s, x) => s + x.k, 0);
  const certe = q.filter(x => x.g >= 4).reduce((s, x) => s + x.k, 0);
  if (!tot)
    return (
      <Scheda larga t="Quanto sono sicuri i numeri">
        <Vuoto h={70}>Si riempie con i primi pasti</Vuoto>
      </Scheda>
    );
  return (
    <Scheda
      larga
      t="Quanto sono sicuri i numeri"
      dice={
        <>
          {n0((certe / tot) * 100)}%<small> da quantità note</small>
        </>
      }
      sotto="Quota delle calorie, secondo come si è saputa la quantità.">
      <div className="certe" role="img" aria-label={q.map(x => `${x.nome} ${n0((x.k / tot) * 100)}%`).join(', ')}>
        {q.map(x => (
          <i key={x.nome} className={`g${x.g}`} style={{ flexGrow: x.k / tot }}>
            {x.k / tot > 0.13 ? `${n0((x.k / tot) * 100)}%` : ''}
          </i>
        ))}
      </div>
      <div className="chiave">
        {q.map(x => (
          <span key={x.nome}>
            <i className={`g${x.g}`} />
            {x.nome}
          </span>
        ))}
      </div>
    </Scheda>
  );
}
