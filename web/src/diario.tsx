import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { alimentiUsati, dataDi, giornoDi, sommaPasti } from '../../nucleo/calcoli.ts';
import { completo } from '../../nucleo/corpo.ts';
import { useApp } from './stato.ts';
import { kcal, maiusc, n0, n1 } from './pezzi.tsx';
import { vibra } from './guscio.ts';
import type { Vai } from './main.tsx';

/** Le iniziali dei giorni nella lingua di chi legge, dal lunedì. */
const INIZIALE = new Intl.DateTimeFormat('it-IT', { weekday: 'narrow' });
export function Diario({
  giorno,
  vaiGiorno,
  apri,
}: {
  giorno: string;
  vaiGiorno: (g: string) => void;
  apri: Vai['apri'];
}) {
  const a = useApp();
  const ver = a.versione();
  const [mese, setMese] = useState(giorno.slice(0, 7));
  const [scheda, setScheda] = useState<'giorni' | 'alimenti'>('giorni');
  const [mis, setMis] = useState<'proteine_g' | 'energia_kcal'>('proteine_g');
  const [q, setQ] = useState('');
  const [qp, setQp] = useState('');
  const oggi = giornoDi(new Date());
  const p = a.a.profilo();
  const per = useMemo(() => {
    const m = new Map<string, { kcal: number; prot: number; titoli: string[] }>();
    const g = new Map<string, ReturnType<typeof a.a.pastiDel>>();
    for (const r of a.a.tutte('pasto')) {
      const l = g.get(r.d.giorno) ?? [];
      l.push(r);
      g.set(r.d.giorno, l);
    }
    for (const [k, l] of g) {
      const s = sommaPasti(l.map(x => x.d)).valori;
      m.set(k, {
        kcal: s.energia_kcal ?? 0,
        prot: s.proteine_g ?? 0,
        titoli: l.sort((x, y) => x.d.ora.localeCompare(y.d.ora)).map(x => x.d.titolo),
      });
    }
    return m;
  }, [ver]);
  const [y, m] = mese.split('-').map(Number);
  const primo = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const quanti = new Date(y, m, 0).getDate();
  const giorni = Array.from({ length: quanti }, (_, i) => `${mese}-${String(i + 1).padStart(2, '0')}`);
  const pieni = giorni.filter(g => per.has(g));
  const sposta = (n: number) => {
    vibra(6);
    const d = new Date(y, m - 1 + n, 1);
    setMese(giornoDi(d).slice(0, 7));
  };
  const rif = mis === 'proteine_g' ? (p.proteine_g ?? 100) : (p.energia_kcal ?? 2200);
  const val = (g: string) => {
    const x = per.get(g);
    return x ? (mis === 'proteine_g' ? x.prot : x.kcal) : null;
  };
  const interi = pieni.filter(g => completo(a.a, g).si);
  const quali = interi.length ? interi : pieni;
  const media = (f: (x: { kcal: number; prot: number }) => number) =>
    quali.reduce((s, g) => s + f(per.get(g)!), 0) / (quali.length || 1);
  const trovati = useMemo(() => {
    const w = qp.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!w.length) return null;
    return a.a
      .tutte('pasto')
      .filter(r => {
        const t = `${r.d.titolo} ${r.d.voci.map(v => v.nome).join(' ')}`.toLowerCase();
        return w.every(x => t.includes(x));
      })
      .sort((x, y) => (y.d.giorno + y.d.ora).localeCompare(x.d.giorno + x.d.ora));
  }, [qp, ver]);
  const al = useMemo(() => alimentiUsati(a.a), [ver]).filter(
    x => !q || x.d.nome.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="vista">
      <header className="cima">
        <h1>Diario</h1>
        <div className="segmenti" role="tablist">
          {(['giorni', 'alimenti'] as const).map(s => (
            <button key={s} role="tab" aria-selected={scheda === s} onClick={() => setScheda(s)}>
              {s === 'giorni' ? 'Giorni' : 'Alimenti'}
            </button>
          ))}
        </div>
      </header>
      {scheda === 'giorni' && (
        <label className="cerca">
          <Search size={18} />
          <input
            id="cerca-pasti"
            type="search"
            value={qp}
            onChange={e => setQp(e.target.value)}
            placeholder="Cerca un pasto o un alimento"
          />
        </label>
      )}
      {scheda === 'giorni' && trovati ? (
        <>
          <p className="riassunto">
            {trovati.length ? (
              <>
                <b>{trovati.length}</b> {trovati.length === 1 ? 'volta' : 'volte'}, l’ultima{' '}
                {trovati[0].d.giorno === oggi
                  ? 'oggi'
                  : `il ${new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' }).format(dataDi(trovati[0].d.giorno))}`}
                .
              </>
            ) : (
              'Nessun pasto con questo nome.'
            )}
          </p>
          <div className="giorni">
            {trovati.slice(0, 100).map((r, i) => {
              const s = sommaPasti([r.d]).valori;
              return (
                <button key={r.id} style={{ '--n': i } as React.CSSProperties} onClick={() => vaiGiorno(r.d.giorno)}>
                  <time>
                    {new Intl.DateTimeFormat('it-IT', { month: 'short' }).format(dataDi(r.d.giorno))}
                    <b>{Number(r.d.giorno.slice(8))}</b>
                  </time>
                  <span>{r.d.titolo}</span>
                  <span className="num">
                    <b>{kcal(s.energia_kcal)}</b>
                    <small>{n0(s.proteine_g)} g prot</small>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      ) : scheda === 'giorni' ? (
        <>
          <div className="mese">
            <button className="tondo" aria-label="Mese prima" onClick={() => sposta(-1)}>
              <ChevronLeft size={20} />
            </button>
            <b>
              {maiusc(
                new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1)),
              )}
            </b>
            <button
              className="tondo"
              aria-label="Mese dopo"
              disabled={mese >= oggi.slice(0, 7)}
              onClick={() => sposta(1)}>
              <ChevronRight size={20} />
            </button>
          </div>
          <div className="calendario" key={mese}>
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className="sett">
                {INIZIALE.format(new Date(2026, 0, 5 + i))}
              </span>
            ))}
            {Array.from({ length: primo }, (_, i) => (
              <span key={`v${i}`} />
            ))}
            {giorni.map(g => {
              const v = val(g);
              return (
                <button
                  key={g}
                  disabled={g > oggi}
                  className={`${v != null ? 'ha' : ''} ${g === oggi ? 'oggi' : ''}`}
                  onClick={() => vaiGiorno(g)}
                  aria-label={`${Number(g.slice(8))}: ${v == null ? 'niente di registrato' : `${n0(per.get(g)!.kcal)} kcal, ${n0(per.get(g)!.prot)} g di proteine`}`}>
                  <b>{Number(g.slice(8))}</b>
                  {v != null && (
                    <i style={{ clipPath: `inset(${100 - Math.max(8, Math.min(100, (v / rif) * 100))}% 0 0 0)` }}>
                      <b>{Number(g.slice(8))}</b>
                    </i>
                  )}
                </button>
              );
            })}
          </div>
          <div className="leggenda">
            <div className="segmenti piccoli" role="tablist">
              <button role="tab" aria-selected={mis === 'proteine_g'} onClick={() => setMis('proteine_g')}>
                Proteine
              </button>
              <button role="tab" aria-selected={mis === 'energia_kcal'} onClick={() => setMis('energia_kcal')}>
                Energia
              </button>
            </div>
            <span>
              Pieno = {n0(rif)} {mis === 'proteine_g' ? 'g' : 'kcal'}
            </span>
          </div>
          {pieni.length ? (
            <>
              <p className="riassunto">
                <b>{pieni.length}</b> {pieni.length === 1 ? 'giorno registrato' : 'giorni registrati'}
                {interi.length > 0 && interi.length < pieni.length ? (
                  <>
                    , <b>{interi.length}</b> {interi.length === 1 ? 'completo' : 'completi'}
                  </>
                ) : (
                  ''
                )}
                . In media{interi.length > 0 && interi.length < pieni.length ? ' nei completi' : ''}{' '}
                <b>{kcal(media(x => x.kcal))}</b> kcal e <b>{n0(media(x => x.prot))}</b> g di proteine.
              </p>
              <div className="giorni">
                {pieni
                  .slice()
                  .reverse()
                  .map((g, i) => (
                    <button key={g} onClick={() => vaiGiorno(g)} style={{ '--n': i } as React.CSSProperties}>
                      <time>
                        {new Intl.DateTimeFormat('it-IT', { weekday: 'short' }).format(dataDi(g))}
                        <b>{Number(g.slice(8))}</b>
                      </time>
                      <span>{per.get(g)!.titoli.join(', ')}</span>
                      <span className="num">
                        <b>{kcal(per.get(g)!.kcal)}</b>
                        <small>{n0(per.get(g)!.prot)} g prot</small>
                      </span>
                    </button>
                  ))}
              </div>
            </>
          ) : (
            <p className="riassunto">
              In questo mese non c’è niente di registrato.
              {[...per.keys()].length > 0 && (
                <>
                  {' '}
                  <button className="link" onClick={() => setMese([...per.keys()].sort().at(-1)!.slice(0, 7))}>
                    Vai agli ultimi giorni
                  </button>
                </>
              )}
            </p>
          )}
        </>
      ) : (
        <>
          <label className="cerca">
            <Search size={18} />
            <input
              id="cerca-alimenti"
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder={`Cerca fra ${a.a.tutte('alimento').length} alimenti`}
            />
          </label>
          <p className="riassunto">
            Si riempie da solo: quello che mangi una volta, la volta dopo ha già i suoi valori e la tua porzione.
          </p>
          <div className="alimenti">
            {al.slice(0, 200).map((x, i) => (
              <button
                key={x.id}
                style={{ '--n': Math.min(i, 14) } as React.CSSProperties}
                onClick={() => apri({ tipo: 'alimento', id: x.id })}>
                <span className="testo">
                  <b>{x.d.nome}</b>
                  <small>
                    {x.volte
                      ? `${x.volte} ${x.volte === 1 ? 'volta' : 'volte'}, di solito ${n0(x.porzione)} g`
                      : 'mai ancora in un pasto'}
                  </small>
                </span>
                <span className="num">
                  <b>{n0(x.d.per100.energia_kcal)}</b>
                  <small>{n1(x.d.per100.proteine_g)} g prot / 100 g</small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
