import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { BookOpen, ChartNoAxesColumn, Settings2, ShoppingBasket, Sun } from 'lucide-react';
import '@fontsource-variable/gabarito';
import '@fontsource-variable/figtree';
import './stile.css';
import { giornoDi } from '../../nucleo/calcoli.ts';
import { app, useApp } from './stato.ts';
import { sembraJson } from '../../nucleo/json.ts';
import { Oggi, Testata } from './oggi.tsx';
import { Componi, composizione } from './componi.tsx';
import { Diario } from './diario.tsx';
import { Andamento } from './andamento.tsx';
import { Impostazioni, FoglioImpostazioni, type Blocco } from './impostazioni.tsx';
import { Inizio, serveInizio } from './inizio.tsx';
import { FoglioComprato, Spesa } from './spesa.tsx';
import { FoglioSettimana } from './settimana.tsx';
import { FoglioAlimento, FoglioNutrienti, FoglioPasto } from './pasto.tsx';
import { Avviso } from './pezzi.tsx';
import { FoglioBere } from './bere.tsx';
import { FoglioCorpo, FoglioPeso } from './corpo.tsx';
import { FoglioBarre } from './barre.tsx';
import { FoglioCervello } from './cervelli.tsx';
import { FoglioJson, incollaSubito } from './json.tsx';
import { nativo, telefono, vibra } from './guscio.ts';
import { esempio } from './vetrina.ts';
import { FasciaEsempio } from './fascia.tsx';
import { daB64 } from './foto.ts';
import { FoglioRiguardo } from './riguardo.tsx';

export type FoglioT =
  | { tipo: 'pasto'; id: string }
  | { tipo: 'nutrienti'; giorno: string }
  | { tipo: 'alimento'; id: string }
  | { tipo: 'bere'; giorno: string }
  | { tipo: 'corpo'; giorno: string }
  | { tipo: 'peso' }
  | { tipo: 'riguardo' }
  | { tipo: 'settimana'; lun: string }
  | { tipo: 'cervello'; id: string | null }
  | { tipo: 'imp'; k: Blocco }
  | { tipo: 'barre'; giorno: string; etichetta?: boolean }
  | { tipo: 'json'; testo: string; perche: string; spesa?: boolean; perInvio?: string }
  | { tipo: 'comprato'; id: string }
  | /** non è un foglio: porta alla pagina Spesa */ { tipo: 'spesa' };
export interface Vai {
  apri: (f: FoglioT) => void;
}
type Vista = 'oggi' | 'diario' | 'spesa' | 'andamento' | 'impostazioni';
const VISTE: [Vista, string, typeof Sun][] = [
  ['oggi', 'Oggi', Sun],
  ['diario', 'Diario', BookOpen],
  ['spesa', 'Spesa', ShoppingBasket],
  ['andamento', 'Andamento', ChartNoAxesColumn],
  ['impostazioni', 'Impostazioni', Settings2],
];
const passa = (f: () => void) => {
  const d = document as Document & { startViewTransition?: (f: () => void) => unknown };
  if (d.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    d.startViewTransition(() => flushSync(f));
  else f();
};

/** Un errore in una pagina non deve lasciare lo schermo bianco: un foglio rotto si chiude, il resto si riapre con un tocco. */
class Riparo extends Component<{ children: ReactNode; chiudi?: () => void }, { rotto: boolean }> {
  state = { rotto: false };
  static getDerivedStateFromError() {
    return { rotto: true };
  }
  componentDidCatch(e: Error) {
    console.error(e);
    if (!this.props.chiudi) return;
    this.props.chiudi();
    app.di('Qualcosa è andato storto qui. I tuoi dati sono al sicuro.', undefined, 'errore');
  }
  render() {
    if (!this.state.rotto) return this.props.children;
    if (this.props.chiudi) return null;
    return (
      <div className="rotto">
        <h1>Qualcosa è andato storto</h1>
        <p>I tuoi dati sono al sicuro. Riapri Ciba e riparti da dove eri.</p>
        <button className="principale" onClick={() => location.reload()}>
          Riapri
        </button>
      </div>
    );
  }
}

function Ciba() {
  const a = useApp();
  const [vista, setVista] = useState<Vista>('oggi');
  // L'esempio si apre sempre su una giornata piena: prima di cena è ieri.
  const [giorno, setGiorno] = useState(() => {
    const g = new Date();
    if (esempio && g.getHours() < 21) g.setDate(g.getDate() - 1);
    return giornoDi(g);
  });
  const [fogli, setFogli] = useState<FoglioT[]>([]);
  const st = useRef({ vista, fogli });
  st.current = { vista, fogli };
  const scorre = useRef<HTMLElement>(null);
  const vai = (v: Vista) => {
    if (v === vista) {
      scorre.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    vibra(8);
    if (!a.avviso?.resta) a.avviso = null;
    if (vista === 'oggi') history.pushState({ v }, '');
    passa(() => setVista(v));
  };
  const apri = (f: FoglioT) => {
    vibra(6);
    if (f.tipo === 'spesa') {
      vai('spesa');
      return;
    }
    if (f.tipo === 'settimana' && f.lun > (a.pref.settimanaVista ?? '')) void a.preferenze({ settimanaVista: f.lun });
    if (!a.avviso?.resta) a.avviso = null;
    history.pushState({ f: 1 }, '');
    setFogli(l => [...l, f]);
  };
  const chiudi = () => history.back();
  const vaiGiorno = (g: string) => {
    setGiorno(g);
    if (vista !== 'oggi') passa(() => setVista('oggi'));
  };
  useEffect(() => {
    const ind = () => {
      const s = st.current;
      if (s.fogli.length) setFogli(l => l.slice(0, -1));
      else if (s.vista !== 'oggi') passa(() => setVista('oggi'));
    };
    addEventListener('popstate', ind);
    return () => removeEventListener('popstate', ind);
  }, []);
  // Dopo mezzanotte, o riaprendo l'app il giorno dopo, «Oggi» è davvero oggi.
  useEffect(() => {
    let g = giornoDi(new Date());
    const c = () => {
      const x = giornoDi(new Date());
      if (x !== g) {
        const prima = g;
        g = x;
        setGiorno(p => (p === prima ? x : p));
      }
      a.cambia();
    };
    const t = setInterval(c, 60_000);
    document.addEventListener('visibilitychange', c);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', c);
    };
  }, []);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)');
    const f = () => {
      const s = a.pref.tema === 'scuro' || (a.pref.tema === 'sistema' && m.matches);
      document.documentElement.dataset.tema = s ? 'scuro' : 'chiaro';
      if (telefono) void nativo('barre', { chiare: vista === 'oggi' || s, chiareSotto: s }).catch(() => {});
    };
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [a.pref.tema, vista]);
  useEffect(() => {
    window.__ritorno = () => a.risveglia();
  }, []);
  useEffect(() => {
    window.__indietro = () => {
      const s = st.current;
      if (!s.fogli.length && s.vista === 'oggi') return false;
      history.back();
      return true;
    };
  }, []);
  useEffect(() => {
    window.__arrivo = v => {
      const x = JSON.parse(v) as { tipo: string; testo?: string; foto?: string[]; id?: string };
      setFogli([]);
      setVista('oggi');
      setGiorno(giornoDi(new Date()));
      if (x.tipo === 'collega') a.chiediCollega(x.testo ?? '');
      else if (x.tipo === 'foto') composizione.foto((x.foto ?? []).map(f => daB64(f)));
      else if (x.tipo === 'incolla')
        setTimeout(() => void incollaSubito((testo, perche) => apri({ tipo: 'json', testo, perche })), 350);
      else if (x.tipo === 'pasto' && x.id?.startsWith('settimana:')) {
        const lun = x.id.slice(10);
        setTimeout(() => apri({ tipo: 'settimana', lun }), 60);
      } else if (x.tipo === 'pasto' && x.id?.startsWith('sistema:')) {
        const k = x.id.slice(8) as Blocco;
        setTimeout(() => apri({ tipo: 'imp', k }), 60);
      } else if (x.tipo === 'pasto' && x.id === 'spesa') {
        history.pushState({ v: 'spesa' }, '');
        setVista('spesa');
      } else if (x.tipo === 'pasto' && x.id) {
        const p = a.a.prendi('pasto', x.id);
        if (p) {
          setGiorno(p.d.giorno);
          setTimeout(() => apri({ tipo: 'pasto', id: p.id }), 60);
        }
      } else if (x.tipo === 'barre') setTimeout(() => apri({ tipo: 'barre', giorno: giornoDi(new Date()) }), 250);
      else if (x.tipo === 'scatta') setTimeout(() => composizione.scatta(), 250);
      else if (x.tipo === 'scrivi') setTimeout(() => composizione.fuoco(), 250);
      else if (x.testo) {
        const t = x.testo;
        void a
          .importa(t)
          .catch(e =>
            sembraJson(t) ? apri({ tipo: 'json', testo: t, perche: (e as Error).message }) : composizione.scrivi(t),
          );
      }
    };
    if (telefono) void nativo('pronto');
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) {
        e.preventDefault();
        composizione.fuoco();
      }
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  // Il pasto appena registrato si porta in vista: giorno giusto, riga al centro, evidenziata.
  useEffect(() => {
    const v = a.arrivo;
    if (!v) return;
    a.arrivo = null;
    const s = st.current;
    if (!v.sempre && (s.vista !== 'oggi' || s.fogli.length)) return;
    if (v.id === 'spesa') {
      if (s.vista === 'oggi') history.pushState({ v: 'spesa' }, '');
      setVista('spesa');
      setTimeout(() => document.querySelector('.in-casa')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 160);
      return;
    }
    setGiorno(v.giorno);
    if (s.vista !== 'oggi') setVista('oggi');
    setTimeout(
      () => document.querySelector(`[data-id="${v.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      120,
    );
  }, [a.arrivo]);
  const viste = VISTE.filter(x => x[0] !== 'spesa' || a.conSpesa());
  // Spenta mentre la si guarda: si torna a Oggi.
  useEffect(() => {
    if (vista === 'spesa' && !a.conSpesa()) setVista('oggi');
  }, [a.pref.spesa, vista]);
  const [inizio, setInizio] = useState(serveInizio);
  const f = fogli.at(-1);
  if (inizio)
    return (
      <div className={`app v-oggi ${f ? 'con-foglio' : ''}`}>
        <Inizio apri={apri} fatto={() => setInizio(false)} />
        {f?.tipo === 'cervello' && <FoglioCervello key={f.id ?? 'nuovo'} id={f.id} chiudi={chiudi} />}
        {f?.tipo === 'riguardo' && <FoglioRiguardo chiudi={chiudi} />}
        <Avviso />
      </div>
    );
  return (
    <div className={`app v-${vista} ${f ? 'con-foglio' : ''}`}>
      {esempio && <FasciaEsempio />}
      <main ref={scorre} className="scorri" key={vista}>
        <Riparo>
          {vista === 'oggi' ? (
            <>
              <Testata giorno={giorno} setGiorno={setGiorno} apri={apri} />
              <Oggi giorno={giorno} apri={apri} />
            </>
          ) : vista === 'diario' ? (
            <Diario giorno={giorno} vaiGiorno={vaiGiorno} apri={apri} />
          ) : vista === 'spesa' ? (
            <Spesa apri={apri} />
          ) : vista === 'andamento' ? (
            <Andamento vaiGiorno={vaiGiorno} apri={apri} />
          ) : (
            <Impostazioni apri={apri} />
          )}
        </Riparo>
      </main>
      <div className="basso">
        {vista === 'oggi' && <Componi giorno={giorno} apri={apri} />}
        <nav
          aria-label="Sezioni"
          style={{ '--qui': viste.findIndex(x => x[0] === vista), '--n': viste.length } as React.CSSProperties}>
          <i className="cursore" />
          {viste.map(([v, n, I]) => (
            <button key={v} aria-current={vista === v ? 'page' : undefined} onClick={() => vai(v)}>
              <I size={21} />
              <span>{n}</span>
            </button>
          ))}
        </nav>
      </div>
      <Riparo key={fogli.length} chiudi={chiudi}>
        {f?.tipo === 'pasto' && (
          <FoglioPasto
            apri={apri}
            key={f.id}
            id={f.id}
            chiudi={chiudi}
            apriAlimento={id => apri({ tipo: 'alimento', id })}
          />
        )}
        {f?.tipo === 'nutrienti' && <FoglioNutrienti giorno={f.giorno} chiudi={chiudi} apri={apri} />}
        {f?.tipo === 'corpo' && <FoglioCorpo giorno={f.giorno} chiudi={chiudi} />}
        {f?.tipo === 'cervello' && <FoglioCervello key={f.id ?? 'nuovo'} id={f.id} chiudi={chiudi} />}
        {f?.tipo === 'imp' && <FoglioImpostazioni key={f.k} k={f.k} chiudi={chiudi} apri={apri} />}
        {f?.tipo === 'settimana' && <FoglioSettimana lun={f.lun} chiudi={chiudi} apri={apri} />}
        {f?.tipo === 'peso' && <FoglioPeso chiudi={chiudi} />}
        {f?.tipo === 'riguardo' && <FoglioRiguardo chiudi={chiudi} />}
        {f?.tipo === 'barre' && <FoglioBarre giorno={f.giorno} etichetta={f.etichetta} chiudi={chiudi} />}
        {f?.tipo === 'bere' && <FoglioBere giorno={f.giorno} chiudi={chiudi} />}
        {f?.tipo === 'json' && (
          <FoglioJson iniziale={f.testo} perche={f.perche} spesa={f.spesa} perInvio={f.perInvio} chiudi={chiudi} />
        )}
        {f?.tipo === 'comprato' && <FoglioComprato key={f.id} id={f.id} chiudi={chiudi} />}
        {f?.tipo === 'alimento' && <FoglioAlimento key={f.id} id={f.id} chiudi={chiudi} />}
      </Riparo>
      <Avviso />
    </div>
  );
}
// Aperta senza schermo dal telefono, la pagina fa solo il lavoro rimasto e si richiude.
if (location.hash === '#sfondo')
  void app
    .avvia(true)
    .then(() => app.sfondo())
    .then(restano => nativo('sfondoFatto', { restano }))
    .catch(() => nativo('sfondoFatto', { restano: 1 }));
else {
  window.__sfondo = () =>
    void app
      .sfondo()
      .then(restano => nativo('sfondoFatto', { restano }))
      .catch(() => nativo('sfondoFatto', { restano: 1 }));
  void app
    .avvia()
    .then(() =>
      createRoot(document.getElementById('app')!).render(
        <Riparo>
          <Ciba />
        </Riparo>,
      ),
    )
    .catch(e => {
      document.getElementById('app')!.textContent = `Ciba non riesce ad aprire i dati: ${(e as Error).message}`;
    });
}
