// Chi capisce i pasti, in ordine. Le regole sono qui, uguali per telefono e computer: si prova dall'alto, e si passa al successivo se uno non può rispondere.
import { ErroreMotore, FORNITORI, type Causa, type ConfigApi } from './motori.ts';

export interface Cervello extends ConfigApi {
  id: string;
  acceso: boolean;
  /** le ultime quattro lettere della chiave, per riconoscerla. La chiave intera non torna mai indietro */
  coda?: string;
  usi?: number;
  ultimo?: number;
  esito?: { quando: number; ok: boolean; ms?: number; dice?: string; causa?: Causa };
  /** fino a quando saltarlo, per esempio perché ha finito la quota */ pausa?: number;
  /** il modello ha detto che non vede le foto */ cieco?: boolean;
}
export const LUNA = 'luna';
export const luna = (modello = 'gpt-6-luna', acceso = true): Cervello => ({
  id: LUNA,
  fornitore: LUNA,
  base: '',
  modello,
  acceso,
});
export const nomeCervello = (c: { fornitore: string; base: string }) =>
  c.fornitore === LUNA
    ? 'Luna'
    : c.fornitore === 'altro'
      ? host(c.base) || 'Un altro'
      : (FORNITORI.find(f => f.id === c.fornitore)?.nome ?? c.fornitore);
export const host = (u: string) => {
  try {
    return new URL(u).hostname;
  } catch {
    return '';
  }
};
/** L'indirizzo deve essere cifrato, a meno che sia un computer di casa o questo. */
export const indirizzoBuono = (u: string) => {
  try {
    const x = new URL(u);
    return (
      x.protocol === 'https:' ||
      (x.protocol === 'http:' &&
        (x.hostname === 'localhost' ||
          (/^\d+(\.\d+){3}$/.test(x.hostname) && /^(127|192\.168|10|100|172\.(1[6-9]|2\d|3[01]))\./.test(x.hostname))))
    );
  } catch {
    return false;
  }
};

const MIN = 60_000;
const RIPOSO: Partial<Record<Causa, number>> = { quota: 30 * MIN, rete: MIN, chiave: 10 * MIN, modello: 10 * MIN };
/** Chi si prova e in che ordine: prima quelli pronti, poi, se non c'è altro, quelli in pausa o che non vedono le foto. */
export function inOrdine(l: Cervello[], foto: boolean, adesso = Date.now()) {
  const a = l.filter(c => c.acceso);
  const pronto = (c: Cervello) => (c.pausa ?? 0) <= adesso && !(foto && c.cieco);
  return [...a.filter(pronto), ...a.filter(c => !pronto(c))];
}

/** Chiede al primo che risponde e segna com'è andata. `segna` salva la lista aggiornata. */
export async function chiediATutti<T>(
  l: Cervello[],
  foto: boolean,
  chiedi: (c: Cervello) => Promise<T>,
  segna: () => void,
): Promise<T> {
  const errori: ErroreMotore[] = [];
  const fila = inOrdine(l, foto);
  if (!fila.length)
    throw new ErroreMotore(
      'assente',
      'Manca chi stima i pasti: imposta un provider API o collega il computer con Luna.',
    );
  for (const c of fila) {
    const t = Date.now();
    try {
      const x = await chiedi(c);
      c.esito = { quando: Date.now(), ok: true, ms: Date.now() - t };
      c.usi = (c.usi ?? 0) + 1;
      c.ultimo = Date.now();
      delete c.pausa;
      segna();
      return x;
    } catch (e) {
      const m = e instanceof ErroreMotore ? e : new ErroreMotore('altro', (e as Error).message);
      errori.push(m);
      c.esito = { quando: Date.now(), ok: false, dice: m.message, causa: m.causa };
      if (m.causa === 'immagini') c.cieco = true;
      const r = RIPOSO[m.causa];
      if (r) c.pausa = Math.max(m.riprova ?? 0, Date.now() + r);
      segna();
    }
  }
  // Se almeno uno può tornare da solo (rete, quota) il messaggio aspetta in coda; la frase però dice il problema da sistemare.
  const attesa = errori.find(e => e.causa === 'rete' || e.causa === 'quota');
  const dice = errori.find(e => e.causa !== 'rete' && e.causa !== 'assente') ?? errori[0];
  if (!attesa) throw dice;
  throw new ErroreMotore(attesa.causa, dice.message, attesa.riprova);
}
/** Il primo che aggiungi passa davanti a Luna; i successivi fanno da riserva a quelli che hai già. */
export function aggiungi<T extends Cervello>(l: T[], c: T): T[] {
  const i = l.findLastIndex(x => x.id !== LUNA && x.acceso) + 1;
  return l.toSpliced(i, 0, c);
}
/** Un cambiamento fatto a mano cancella pause ed errori vecchi. */
export const ripulito = (c: Cervello): Cervello => {
  const { pausa: _p, esito: _e, cieco: _c, ...x } = c;
  return x;
};
export const PROVA = {
  sistema: 'Rispondi solo con un oggetto JSON.',
  testo: 'Rispondi esattamente così: {"ok":true}',
  immagini: [],
};
