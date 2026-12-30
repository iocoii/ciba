import { fasciaGiorno } from '../../nucleo/margine.ts';
import { useMemo, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, Scale, ScanText, Watch } from 'lucide-react';
import { dataDi, giornoDi, spostaGiorno, valoreVoce } from '../../nucleo/calcoli.ts';
import { NUTRIENTI, RIF_CAFFEINA, type Nutriente } from '../../nucleo/tipi.ts';
import { quantoFa, statoBand } from '../../nucleo/band.ts';
import { rifAcqua, rifDi } from '../../nucleo/persona.ts';
import { macroDi } from '../../nucleo/piano.ts';
import { lunediDi } from '../../nucleo/settimana.ts';
import { media as mediaDi, periodo, raggruppa, sposta, type Vista } from '../../nucleo/periodo.ts';
import { app, useApp } from './stato.ts';
import { Barra, dataBreve, dataMedia, kcal, maiusc, n0, n1 } from './pezzi.tsx';
import { SchedaInvio, SchedaNota } from './oggi.tsx';
import { GraficoPeso } from './peso.tsx';
import { TuttiSegnali } from './segnali.tsx';
import { Circolo, litri } from './bere.tsx';
import { Ballo, CiboPeso, Conto } from './periodi.tsx';
import {
  alGiorno,
  Battito,
  Confronti,
  Giorni,
  intervallo,
  MacroGiorni,
  Mappa,
  Mesi,
  nomeSecchio,
  Notti,
  Nuvola,
  Orari,
  Orologio,
  parziali,
  PerPasto,
  raccogli,
  Scheda,
  Settimana,
  Sicurezza,
  Specchio,
  Trama,
  type Mira,
} from './grafici.tsx';
import { vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

/** Le letture già fatte si riconoscono dall'inizio, in qualunque lingua siano state chieste. */
export const LETTURA = /^(Lettura d|Guarda i miei ultimi|Reading from|Lectura del|Lesung vom|Lecture du)/;
const SEZIONI = [
  ['sintesi', 'Sintesi'],
  ['cibo', 'Cibo'],
  ['ritmo', 'Ritmo'],
  ['bere', 'Bere'],
  ['corpo', 'Corpo'],
] as const;
type Sezione = (typeof SEZIONI)[number][0];
const VISTE: [Vista, string][] = [
  ['settimana', 'Settimana'],
  ['mese', 'Mese'],
  ['trimestre', '3 mesi'],
  ['anno', 'Anno'],
];
let ultima: Sezione = 'sintesi';
let ultimaVista: Vista | null = null;
const MESE = new Intl.DateTimeFormat('it-IT', { month: 'long' }),
  MESE_ANNO = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' }),
  CORTO = new Intl.DateTimeFormat('it-IT', { month: 'short', year: '2-digit' });
const DICE = 'Chiari: giorni a metà, fuori dalla media.';

export function Andamento({ vaiGiorno, apri }: { vaiGiorno: (g: string) => void; apri: Vai['apri'] }) {
  const a = useApp();
  const ver = a.versione();
  const [scelta, setSez] = useState<Sezione>(ultima);
  const oggi = giornoDi(new Date());
  const [qui, setQui] = useState<number | null>(null);
  const [quiG, setQuiG] = useState<number | null>(null);
  const [tutti, setTutti] = useState(false);
  const p = a.a.profilo();
  // Se nell'ultimo mese non c'è niente si parte dagli ultimi giorni con dati, non da una pagina vuota.
  const [fine, setFine] = useState(() => {
    const g = a.a
      .tutte('pasto')
      .map(x => x.d.giorno)
      .sort()
      .at(-1);
    return g && g < spostaGiorno(oggi, -29) ? g : oggi;
  });
  // Nei primi giorni di un mese il mese è quasi vuoto: si parte dalle ultime tredici settimane.
  const [vista, setVista] = useState<Vista>(() => ultimaVista ?? (Number(fine.slice(8)) < 8 ? 'trimestre' : 'mese'));
  const P = useMemo(() => periodo(vista, fine), [vista, fine]);
  const giorni = P.giorni;
  const D = useMemo(() => raccogli(a.a, giorni, P), [ver, P]);
  // Orari, notti e battito si leggono un giorno per colonna.
  const G = useMemo(() => alGiorno(D), [D]);
  const miraG: Mira = { qui: quiG, setQui: setQuiG };
  const fino = P.a < oggi ? P.a : oggi;
  const vai = (g: string) => {
    vibra(6);
    setQui(null);
    setQuiG(null);
    setFine(g > oggi ? oggi : g);
  };
  const mira: Mira = { qui, setQui };
  const tutti_ = D.somme.filter(x => !!x);
  const pieni = D.somme.filter((x, i) => !!x && D.completi[i]);
  const ok = pieni.length ? pieni : tutti_;
  const meta = D.meta;
  const media = (k: Nutriente) => mediaDi(ok.map(x => x![k]));
  const ultimo = a.a
    .tutte('pasto')
    .map(x => x.d.giorno)
    .filter(g => g < giorni[0])
    .sort()
    .at(-1);
  const contati = D.pasti.filter((x, i) => x.length && (pieni.length ? D.completi[i] : true));
  const fra = (k: Nutriente) => {
    const f = fasciaGiorno(contati.flat(), k);
    return f && { min: f.min / contati.length, max: f.max / contati.length };
  };
  const micro = NUTRIENTI.filter(x => x.rif && x.k !== 'sodio_mg')
    .map(x => ({ ...x, rif: rifDi(x.k, p), m: media(x.k), f: fra(x.k) }))
    .filter(x => x.m != null)
    .sort((x, y) => x.m! / x.rif! - y.m! / y.rif!);
  const prot = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of D.voci) m.set(v.nome, (m.get(v.nome) ?? 0) + (valoreVoce(v, 'proteine_g') ?? 0));
    return [...m].sort((x, y) => y[1] - x[1]).slice(0, 6);
  }, [D]);
  const pochi = micro.filter(x => x.m! < x.rif! * 0.97 && (x.f?.max ?? 0) < x.rif!).slice(0, 5);
  const inv = a.invii.find(i => i.periodo && !i.segnale);
  const nota = a.a
    .tutte('nota')
    .filter(x => LETTURA.test(x.d.domanda))
    .sort((x, y) => y.agg - x.agg)[0];
  const leggi = () => {
    if (nota) void app.scrivi([{ ...nota, via: true, agg: Math.max(Date.now(), nota.agg + 1) }]);
    void app.leggiPeriodo(giorni[0], fino, `Lettura dal ${dataBreve(dataDi(giorni[0]))} al ${dataBreve(dataDi(fino))}`);
  };
  const seg = { D, mira };
  const sb = useMemo(() => statoBand(a.a, oggi), [ver, oggi]);
  const quiBand = D.band.some(b => !!b);
  const poco = parziali(D);
  const senzaBand = sb ? 'Nessun dato in questi giorni' : 'In attesa della band';
  const piu = (k: Nutriente) =>
    raggruppa(
      D.somme.map(x => x?.[k] ?? null),
      D.secchi,
      meta,
    );
  const numeri = [piu('energia_kcal'), piu('proteine_g'), piu('carboidrati_g'), piu('grassi_g')];
  /** Da una riga dei numeri si scende di un gradino: dall'anno al mese, dal mese alla settimana, dalla settimana al giorno. */
  const apriSecchio = (g: string) => {
    if (P.grana === 'giorno') return vaiGiorno(g);
    ultimaVista = P.grana === 'mese' ? 'mese' : 'settimana';
    setVista(ultimaVista);
    vai(g);
    document.querySelector('.scorri')?.scrollTo({ top: 0 });
  };
  const ob = mediaDi(D.obiettivi);
  const anno = (g: string) => g.slice(0, 4) === oggi.slice(0, 4);
  const nome =
    vista === 'mese'
      ? maiusc((anno(P.da) ? MESE : MESE_ANNO).format(dataDi(P.da)))
      : vista === 'anno'
        ? `${CORTO.format(dataDi(P.da))} – ${CORTO.format(dataDi(P.a))}`
        : intervallo(P.da, P.a);
  const conBere = a.conAcqua() || a.conCaffe();
  const sezioni = SEZIONI.filter(x => x[0] !== 'bere' || conBere);
  const sez = scelta === 'bere' && !conBere ? 'sintesi' : scelta;
  const cambia = (s: Sezione) => {
    vibra(6);
    ultima = s;
    setQui(null);
    setQuiG(null);
    setSez(s);
    document.querySelector('.scorri')?.scrollTo({ top: 0 });
  };
  return (
    <div className="vista andamento">
      <header className="cima">
        <h1>Andamento</h1>
        <div className="mese">
          <button className="tondo" aria-label="Periodo prima" onClick={() => vai(sposta(vista, fine, -1))}>
            <ChevronLeft size={20} />
          </button>
          <div className="quando">
            <b>{nome}</b>
            {P.a < oggi && (
              <button onClick={() => vai(oggi)}>
                <u>torna a oggi</u>
              </button>
            )}
          </div>
          <button
            className="tondo"
            aria-label="Periodo dopo"
            disabled={P.a >= oggi}
            onClick={() => vai(sposta(vista, fine, 1))}>
            <ChevronRight size={20} />
          </button>
        </div>
      </header>
      <div className="segmenti larghi" role="tablist" aria-label="Periodo">
        {VISTE.map(([x, t]) => (
          <button
            key={x}
            role="tab"
            aria-selected={vista === x}
            onClick={() => {
              vibra(6);
              ultimaVista = x;
              setQui(null);
              setQuiG(null);
              setVista(x);
            }}>
            {t}
          </button>
        ))}
      </div>
      <div className="fissa">
        <div
          className="sezioni"
          role="tablist"
          aria-label="Sezioni"
          style={{ '--qui': sezioni.findIndex(x => x[0] === sez), '--n': sezioni.length } as React.CSSProperties}>
          <i className="cursore" />
          {sezioni.map(([s, t]) => (
            <button key={s} role="tab" aria-selected={sez === s} onClick={() => cambia(s)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="griglia-g" key={sez}>
        {sez === 'sintesi' && (
          <>
            {ok.length ? (
              <Conto p={P} ancora={fine} />
            ) : (
              <div className="vuoto larga">
                <p>Nessun pasto registrato in questo periodo.</p>
                {ultimo && (
                  <button className="secondario" onClick={() => vai(ultimo)}>
                    Vai agli ultimi, {dataMedia(dataDi(ultimo))}
                  </button>
                )}
              </div>
            )}
            <Giorni
              nome="Energia"
              u="kcal"
              f={kcal}
              v={D.somme.map(x => x?.energia_kcal ?? null)}
              poco={meta}
              pocoDice={DICE}
              rifs={D.obiettivi}
              vuoto="Si riempie con i primi pasti"
              {...seg}
            />
            <Giorni
              nome="Proteine"
              u="g"
              v={D.somme.map(x => x?.proteine_g ?? null)}
              poco={meta}
              pocoDice={DICE}
              rif={p.proteine_g}
              vuoto="Si riempie con i primi pasti"
              {...seg}
            />
            <Ballo p={P} ancora={fine} />
            <TuttiSegnali apri={apri} />
            <Mesi a={a.a} proteine={p.proteine_g ?? 100} energia={ob ?? 2000} vaiGiorno={vaiGiorno} />
            <button
              className="riga-corpo riga-settimana larga"
              onClick={() => apri({ tipo: 'settimana', lun: lunediDi(fino) })}>
              <span>
                <CalendarCheck size={18} />
                <b>Il racconto della settimana</b>
              </span>
              <ChevronRight size={18} className="freccia" />
            </button>
            {ok.length > 0 && (
              <>
                <Scheda
                  larga
                  t="Che cosa arriva di meno"
                  dice={
                    <button className="link" onClick={() => setTutti(!tutti)}>
                      {tutti ? 'Solo i primi' : 'Tutti'}
                    </button>
                  }>
                  {(tutti ? micro : pochi.length ? pochi : micro.slice(0, 3)).map(x => (
                    <div className="striscia" key={x.k}>
                      <span>{x.nome}</span>
                      <Barra v={x.m!} max={x.rif!} f={x.f} />
                      <b>
                        {x.f ? `${n1(x.f.min)}–${n1(x.f.max)}` : n1(x.m)}
                        <small>
                          {' '}
                          di {n0(x.rif)} {x.u}
                        </small>
                      </b>
                    </div>
                  ))}
                </Scheda>
                {(a.conModello() || inv || nota) && (
                  <Scheda larga t="Lettura del periodo">
                    {inv ? (
                      <SchedaInvio i={inv} apri={apri} />
                    ) : nota ? (
                      <SchedaNota r={nota} />
                    ) : (
                      <p className="dettaglio">
                        Il modello legge i giorni di questo periodo, uno per uno, e dice che cosa si vede, con due o tre
                        proposte.
                      </p>
                    )}
                    <button className="secondario" disabled={!!inv} onClick={leggi}>
                      <ScanText size={18} />
                      {nota ? 'Rileggi il periodo' : 'Fammi leggere il periodo'}
                    </button>
                  </Scheda>
                )}
                <details className="altro larga">
                  <summary>Vedi i numeri</summary>
                  {P.grana !== 'giorno' && <p className="nota-c">Medie al giorno, sui giorni interi.</p>}
                  <div className="tabella">
                    <table>
                      <thead>
                        <tr>
                          <th>{P.grana === 'giorno' ? 'Giorno' : P.grana === 'mese' ? 'Mese' : 'Settimana'}</th>
                          <th>kcal</th>
                          <th>Prot.</th>
                          <th>Carbo</th>
                          <th>Grassi</th>
                          {P.grana !== 'giorno' && <th>Giorni</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {D.secchi.map((c, i) => {
                          const [e, pr, ca, gr] = numeri.map(x => x[i]);
                          return e.v == null ? null : (
                            <tr key={c.da} onClick={() => apriSecchio(c.da)}>
                              <td>{nomeSecchio(c, P.grana)}</td>
                              <td>{kcal(e.v)}</td>
                              <td>{n0(pr.v)} g</td>
                              <td>{n0(ca.v)} g</td>
                              <td>{n0(gr.v)} g</td>
                              {P.grana !== 'giorno' && <td>{e.n}</td>}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
          </>
        )}
        {sez === 'cibo' && (
          <>
            <MacroGiorni {...seg} />
            {(
              [
                ['Carboidrati', 'carboidrati_g', 'carboidrati'],
                ['Grassi', 'grassi_g', 'grassi'],
              ] as const
            ).map(([t, k, m]) => (
              <Giorni
                key={k}
                nome={t}
                u="g"
                tinta={m === 'grassi' ? 'grassi' : 'carbo'}
                v={D.somme.map(x => x?.[k] ?? null)}
                poco={meta}
                pocoDice={DICE}
                rifs={D.obiettivi.map(o => macroDi(p, o)[m] ?? null)}
                vuoto="Si riempie con i primi pasti"
                {...seg}
              />
            ))}
            <Giorni
              nome="Fibra"
              u="g"
              v={D.somme.map(x => x?.fibra_g ?? null)}
              poco={meta}
              pocoDice={DICE}
              rif={macroDi(p, ob).fibra}
              vuoto="Si riempie con i primi pasti"
              larga
              {...seg}
            />
            <Trama D={D} prot={p.proteine_g ?? 100} />
            <Mappa D={D} />
            {prot.length > 0 && (
              <Scheda larga t="Da dove vengono le proteine">
                {prot.map(([nome, g]) => (
                  <div className="striscia" key={nome}>
                    <span>{nome}</span>
                    <Barra v={g} max={prot[0][1]} />
                    <b>
                      {n0(g)}
                      <small> g</small>
                    </b>
                  </div>
                ))}
              </Scheda>
            )}
            <PerPasto D={D} />
            <Nuvola D={D} apri={id => apri({ tipo: 'alimento', id })} />
            <Sicurezza D={D} />
          </>
        )}
        {sez === 'ritmo' && (
          <>
            <Settimana D={D} />
            <Orologio D={D} />
            <Orari D={G} mira={miraG} cosa="pasti" />
            <Giorni
              nome="Pasti al giorno"
              u=""
              v={D.pasti.map(l => l.length || null)}
              f={n1}
              vuoto="Si riempie con i primi pasti"
              larga
              {...seg}
            />
          </>
        )}
        {sez === 'bere' && (
          <>
            {a.conAcqua() && (
              <Giorni
                nome="Quanto bevi"
                u="l"
                tinta="acqua"
                v={D.acqua.map(x => (x == null ? null : x / 1000))}
                rif={(p.acqua_ml ?? rifAcqua(p)) / 1000}
                f={n1}
                vuoto="Si riempie col primo bicchiere"
                larga
                {...seg}
              />
            )}
            {a.conCaffe() && (
              <>
                <Giorni
                  nome="Caffeina"
                  u="mg"
                  tinta="caffe"
                  v={D.caffeina}
                  rif={p.caffeina_mg ?? RIF_CAFFEINA}
                  rifNome="soglia EFSA"
                  vuoto="Si riempie col primo caffè"
                  larga
                  {...seg}
                />
                <div className="larga">
                  <Circolo giorno={quiG != null ? G.giorni[quiG] : fino} />
                </div>
                <Orari D={G} mira={miraG} cosa="caffe" />
              </>
            )}
            <button className="secondario larga" onClick={() => apri({ tipo: 'bere', giorno: oggi })}>
              Segna qualcosa da bere
            </button>
          </>
        )}
        {sez === 'corpo' && (
          <>
            <GraficoPeso larga />
            <CiboPeso p={P} ancora={fine} />
            <button className="secondario" onClick={() => apri({ tipo: 'peso' })}>
              <Scale size={18} />
              Pesati, o scegli una meta
            </button>
            <button className="secondario" onClick={() => apri({ tipo: 'corpo', giorno: oggi })}>
              <Scale size={18} />
              Obiettivo e consumo vero
            </button>
            <Giorni
              nome="Allenamento"
              u="min"
              tinta="corpo"
              v={D.att}
              totale
              vuoto={a.conModello() ? 'Scrivi «40 minuti di trazioni»' : 'Arriva dalla chat o dall’orologio'}
              larga
              {...seg}
            />
            {sb && (
              <div className="banda larga">
                <Watch size={20} />
                <span>
                  <b>
                    {sb.ferma
                      ? `Band ferma dal ${dataMedia(dataDi(sb.ultimo))}`
                      : `Band aggiornata a ${quantoFa(sb.ultimo, oggi)}`}
                  </b>
                  <small>
                    {sb.ferma ? `${maiusc(quantoFa(sb.ultimo, oggi))}. ` : ''}
                    {sb.giorni} giorni di dati, dal {dataMedia(dataDi(sb.primo))}.
                  </small>
                </span>
                {!quiBand && (
                  <button
                    className="secondario"
                    onClick={() => {
                      vibra(6);
                      vai(sb.ultimo);
                    }}>
                    Mostrali
                  </button>
                )}
              </div>
            )}
            {a.conBand() && (
              <>
                <Giorni
                  nome="Passi"
                  u=""
                  tinta="moto"
                  v={D.band.map(b => b?.passi ?? null)}
                  poco={poco}
                  vuoto={senzaBand}
                  {...seg}
                />
                <Giorni
                  nome="Movimento"
                  u="kcal"
                  f={kcal}
                  tinta="moto"
                  v={D.band.map(b => b?.kcal ?? null)}
                  poco={poco}
                  vuoto={senzaBand}
                  {...seg}
                />
                <Notti D={G} mira={miraG} vuoto={senzaBand} />
                <Specchio D={D} vuoto={senzaBand} />
                <Confronti a={a.a} giorni={giorni} />
                <Giorni
                  nome="Ore di sonno"
                  u="h"
                  tinta="notte"
                  v={D.band.map(b => (b?.sonno_min ? b.sonno_min / 60 : null))}
                  f={n1}
                  vuoto={senzaBand}
                  {...seg}
                />
                <Giorni
                  nome="Battito a riposo"
                  u="bpm"
                  linea
                  tinta="cuore"
                  v={D.band.map(b => b?.battito_riposo ?? null)}
                  vuoto={senzaBand}
                  {...seg}
                />
                <Battito D={G} mira={miraG} vuoto={senzaBand} />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
