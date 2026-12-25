import { useMemo, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, Scale, ScanText, Watch } from 'lucide-react';
import { dataDi, giornoDi, sommaPasti, spostaGiorno, valoreVoce } from '../../nucleo/calcoli.ts';
import { NUTRIENTI, RIF_ACQUA, RIF_CAFFEINA, type Nutriente } from '../../nucleo/tipi.ts';
import { quantoFa, statoBand } from '../../nucleo/band.ts';
import { rifDi } from '../../nucleo/persona.ts';
import { completo, pesoLiscio } from '../../nucleo/corpo.ts';
import { lunediDi } from '../../nucleo/settimana.ts';
import { app, useApp } from './stato.ts';
import { Barra, dataBreve, dataMedia, kcal, maiusc, n0, n1 } from './pezzi.tsx';
import { SchedaInvio, SchedaNota } from './oggi.tsx';
import { TuttiSegnali } from './segnali.tsx';
import { Circolo, litri } from './bere.tsx';
import {
  Battito,
  Confronti,
  Giorni,
  MacroGiorni,
  Mappa,
  Mesi,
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

const SEZIONI = [
  ['sintesi', 'Sintesi'],
  ['cibo', 'Cibo'],
  ['ritmo', 'Ritmo'],
  ['bere', 'Bere'],
  ['corpo', 'Corpo'],
] as const;
type Sezione = (typeof SEZIONI)[number][0];
let ultima: Sezione = 'sintesi';
const DICE = 'Chiari: giorni a metà, fuori dalla media.';

export function Andamento({ vaiGiorno, apri }: { vaiGiorno: (g: string) => void; apri: Vai['apri'] }) {
  const a = useApp();
  const ver = a.versione();
  const [sez, setSez] = useState<Sezione>(ultima);
  const [n, setN] = useState(30);
  const oggi = giornoDi(new Date());
  const [qui, setQui] = useState<number | null>(null);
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
  const giorni = useMemo(() => Array.from({ length: n }, (_, i) => spostaGiorno(fine, i - n + 1)), [n, fine]);
  const D = useMemo(() => raccogli(a.a, giorni), [ver, giorni]);
  const mira: Mira = { qui, setQui };
  const tutti_ = D.somme.filter(x => !!x);
  const pieni = D.somme.filter((x, i) => !!x && D.completi[i]);
  const ok = pieni.length ? pieni : tutti_;
  const meta = D.somme.map((x, i) => !!x && !D.completi[i]);
  const media = (k: Nutriente) => {
    const v = ok.map(x => x![k]).filter((x): x is number => x != null);
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
  };
  const ultimo = a.a
    .tutte('pasto')
    .map(x => x.d.giorno)
    .filter(g => g < giorni[0])
    .sort()
    .at(-1);
  const micro = NUTRIENTI.filter(x => x.rif && x.k !== 'sodio_mg')
    .map(x => ({ ...x, rif: rifDi(x.k, p), m: media(x.k) }))
    .filter(x => x.m != null)
    .sort((x, y) => x.m! / x.rif! - y.m! / y.rif!);
  const mp = media('proteine_g');
  const prot = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of D.voci) m.set(v.nome, (m.get(v.nome) ?? 0) + (valoreVoce(v, 'proteine_g') ?? 0));
    return [...m].sort((x, y) => y[1] - x[1]).slice(0, 6);
  }, [D]);
  const inv = a.invii.find(i => i.periodo && !i.segnale);
  const nota = a.a
    .tutte('nota')
    .filter(x => /^(Lettura dal|Guarda i miei ultimi)/.test(x.d.domanda))
    .sort((x, y) => y.agg - x.agg)[0];
  const leggi = () => {
    if (nota) void app.scrivi([{ ...nota, via: true, agg: Date.now() }]);
    void app.leggiPeriodo(giorni[0], fine, `Lettura dal ${dataBreve(dataDi(giorni[0]))} al ${dataBreve(dataDi(fine))}`);
  };
  const seg = { D, mira };
  const liscio = useMemo(() => pesoLiscio(a.a), [ver]);
  const mese = liscio.filter(x => x.giorno <= spostaGiorno(oggi, -21)).at(-1);
  const sb = useMemo(() => statoBand(a.a, oggi), [ver, oggi]);
  const quiBand = D.band.some(b => !!b);
  const poco = parziali(D);
  const senzaBand = sb ? 'Nessun dato in questi giorni' : 'In attesa della band';
  // Il confronto col periodo prima c'è solo se tutti e due hanno abbastanza giorni.
  const prima = useMemo(() => {
    const l = Array.from({ length: n }, (_, i) => a.a.pastiDel(spostaGiorno(giorni[0], i - n))).filter(
      x => x.length && completo(a.a, x[0].d.giorno).si,
    );
    return l.length < 3
      ? null
      : l.reduce((s, x) => s + (sommaPasti(x.map(q => q.d)).valori.proteine_g ?? 0), 0) / l.length;
  }, [ver, giorni]);
  const diff = prima != null && ok.length >= 3 && mp != null ? Math.round(mp - prima) : null;
  const cambia = (s: Sezione) => {
    vibra(6);
    ultima = s;
    setQui(null);
    setSez(s);
    document.querySelector('.scorri')?.scrollTo({ top: 0 });
  };
  return (
    <div className="vista andamento">
      <header className="cima">
        <h1>Andamento</h1>
        <div className="segmenti" role="tablist" aria-label="Periodo">
          {(
            [
              [7, '7 gg'],
              [30, '30 gg'],
              [90, '90 gg'],
            ] as const
          ).map(([x, t]) => (
            <button
              key={x}
              role="tab"
              aria-label={`${x} giorni`}
              aria-selected={n === x}
              onClick={() => {
                vibra(6);
                setN(x);
              }}>
              {t}
            </button>
          ))}
        </div>
      </header>
      <div className="fissa">
        <div
          className="sezioni"
          role="tablist"
          aria-label="Sezioni"
          style={{ '--qui': SEZIONI.findIndex(x => x[0] === sez) } as React.CSSProperties}>
          <i className="cursore" />
          {SEZIONI.map(([s, t]) => (
            <button key={s} role="tab" aria-selected={sez === s} onClick={() => cambia(s)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="mese">
        <button className="tondo" aria-label="Periodo prima" onClick={() => setFine(spostaGiorno(fine, -n))}>
          <ChevronLeft size={20} />
        </button>
        <div className="quando">
          <b>
            {qui != null
              ? dataMedia(dataDi(giorni[qui]))
              : `${dataBreve(dataDi(giorni[0]))} – ${dataBreve(dataDi(fine))}`}
          </b>
          {fine < oggi && (
            <button
              onClick={() => {
                vibra(6);
                setFine(oggi);
              }}>
              {quantoFa(fine, oggi)} · <u>torna a oggi</u>
            </button>
          )}
        </div>
        <button
          className="tondo"
          aria-label="Periodo dopo"
          disabled={fine >= oggi}
          onClick={() => {
            const x = spostaGiorno(fine, n);
            setFine(x > oggi ? oggi : x);
          }}>
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="griglia-g" key={sez}>
        {sez === 'sintesi' && (
          <>
            <button
              className="riga-corpo riga-settimana larga"
              onClick={() => apri({ tipo: 'settimana', lun: lunediDi(fine) })}>
              <span>
                <CalendarCheck size={18} />
                <b>Settimana per settimana</b>
              </span>
              <ChevronRight size={18} className="freccia" />
            </button>
            {ok.length ? (
              <p className="titolone larga">
                <b>{n0(mp)} g</b> di proteine al giorno{p.proteine_g ? <> su {n0(p.proteine_g)}</> : null}
                <small>
                  Media su {ok.length}{' '}
                  {pieni.length
                    ? ok.length === 1
                      ? 'giorno completo'
                      : 'giorni completi'
                    : ok.length === 1
                      ? 'giorno a metà'
                      : 'giorni a metà'}
                  , {kcal(media('energia_kcal'))} kcal.
                  {pieni.length > 0 && tutti_.length > pieni.length
                    ? ` ${tutti_.length - pieni.length === 1 ? 'Un altro è' : `Altri ${tutti_.length - pieni.length} sono`} a metà e non ${tutti_.length - pieni.length === 1 ? 'conta' : 'contano'}.`
                    : ''}
                  {diff ? ` ${diff > 0 ? '+' : '−'}${Math.abs(diff)} g di proteine rispetto ai ${n} giorni prima.` : ''}
                </small>
              </p>
            ) : (
              <div className="vuoto larga">
                <p>Nessun pasto registrato in questo periodo.</p>
                {ultimo && (
                  <button className="secondario" onClick={() => setFine(ultimo)}>
                    Vai agli ultimi, {dataMedia(dataDi(ultimo))}
                  </button>
                )}
              </div>
            )}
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
            <TuttiSegnali apri={apri} />
            <Mesi a={a.a} rif={p.proteine_g ?? 100} vaiGiorno={vaiGiorno} />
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
                  {(tutti ? micro : micro.slice(0, 5)).map(x => (
                    <div className="striscia" key={x.k}>
                      <span>{x.nome}</span>
                      <Barra v={x.m!} max={x.rif!} />
                      <b>
                        {n1(x.m)}
                        <small>
                          {' '}
                          di {n0(x.rif)} {x.u}
                        </small>
                      </b>
                    </div>
                  ))}
                </Scheda>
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
                <details className="altro larga">
                  <summary>Vedi i numeri</summary>
                  <div className="tabella">
                    <table>
                      <thead>
                        <tr>
                          <th>Giorno</th>
                          <th>kcal</th>
                          <th>Prot.</th>
                          <th>Bevuto</th>
                          <th>Caff.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {giorni.map(
                          (g, i) =>
                            (D.somme[i] || D.acqua[i] || D.caffeina[i] != null) && (
                              <tr key={g} onClick={() => vaiGiorno(g)}>
                                <td>{dataBreve(dataDi(g))}</td>
                                <td>{kcal(D.somme[i]?.energia_kcal)}</td>
                                <td>{D.somme[i] ? `${n0(D.somme[i]!.proteine_g)} g` : '–'}</td>
                                <td>{D.acqua[i] ? litri(D.acqua[i]!) : '–'}</td>
                                <td>{D.caffeina[i] == null ? '–' : `${n0(D.caffeina[i])} mg`}</td>
                              </tr>
                            ),
                        )}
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
            <Mappa D={D} />
            <MacroGiorni {...seg} />
            <Nuvola D={D} apri={id => apri({ tipo: 'alimento', id })} />
            <PerPasto D={D} />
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
            <Trama D={D} prot={p.proteine_g ?? 100} />
            <Sicurezza D={D} />
          </>
        )}
        {sez === 'ritmo' && (
          <>
            <Orologio D={D} />
            <Orari D={D} mira={mira} cosa="pasti" />
            <Settimana D={D} rif={p.proteine_g ?? 100} />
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
            <Giorni
              nome="Quanto bevi"
              u="l"
              tinta="acqua"
              v={D.acqua.map(x => (x == null ? null : x / 1000))}
              rif={(p.acqua_ml ?? RIF_ACQUA) / 1000}
              f={n1}
              vuoto="Si riempie col primo bicchiere"
              larga
              {...seg}
            />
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
              <Circolo giorno={qui != null ? giorni[qui] : fine} />
            </div>
            <Orari D={D} mira={mira} cosa="caffe" />
            <button className="secondario larga" onClick={() => apri({ tipo: 'bere', giorno: oggi })}>
              Segna qualcosa da bere
            </button>
          </>
        )}
        {sez === 'corpo' && (
          <>
            <Giorni
              nome="Peso"
              u="kg"
              linea
              tinta="corpo"
              v={D.peso}
              f={n1}
              vuoto="Segnalo qui sotto, una volta a settimana"
              larga
              {...seg}
            />
            {liscio.length >= 4 && (
              <p className="nota-g larga">
                Senza i su e giù di ogni giorno sei a <b>{n1(liscio.at(-1)!.kg)} kg</b>
                {mese
                  ? `, ${mese.kg === liscio.at(-1)!.kg ? 'fermo' : `${liscio.at(-1)!.kg > mese.kg ? '+' : '−'}${n1(Math.abs(liscio.at(-1)!.kg - mese.kg))} kg`} dal ${dataMedia(dataDi(mese.giorno))}`
                  : ''}
                . Guarda questo, non la singola pesata.
              </p>
            )}
            <button className="secondario" onClick={() => apri({ tipo: 'corpo', giorno: oggi })}>
              <Scale size={18} />
              Obiettivo, peso e consumo vero
            </button>
            <Giorni
              nome="Allenamento"
              u="min"
              tinta="corpo"
              v={D.att}
              vuoto="Scrivi «40 minuti di trazioni»"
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
                      setFine(sb.ultimo);
                    }}>
                    Mostrali
                  </button>
                )}
              </div>
            )}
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
            <Notti D={D} mira={mira} vuoto={senzaBand} />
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
            <Battito D={D} mira={mira} vuoto={senzaBand} />
          </>
        )}
      </div>
    </div>
  );
}
