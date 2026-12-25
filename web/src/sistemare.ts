// Le cose di Ciba che ogni tanto hanno bisogno di una persona. Stanno in un posto solo, e se non ce ne sono non si vede niente.
import { quantoFa, statoBand } from '../../nucleo/band.ts';
import { giornoDi, dataDi } from '../../nucleo/calcoli.ts';
import { LUNA, nomeCervello } from '../../nucleo/cervelli.ts';
import type { App } from './stato.ts';
import type { Blocco } from './impostazioni.tsx';
import { diretto, esempio, soloWeb } from './vetrina.ts';
import { telefono } from './guscio.ts';

export interface DaFare {
  id: string;
  t: string;
  dice: string;
  dove: Blocco;
}
const giorni = (da: string, a: string) => Math.round((dataDi(a).getTime() - dataDi(da).getTime()) / 864e5);
const dette = (n: number) => (n === 1 ? 'un giorno' : `${n} giorni`);

export function daSistemare(a: App, avvisi: boolean | null): DaFare[] {
  const oggi = giornoDi(new Date());
  const l: DaFare[] = [];
  for (const c of a.cervelli()) {
    if (!c.acceso || !c.esito || c.esito.ok || !['chiave', 'modello', 'quota'].includes(c.esito.causa ?? '')) continue;
    if (c.id === LUNA && diretto && !a.nodi.length) continue;
    l.push({
      id: `c-${c.id}`,
      t: `${nomeCervello(c)} non risponde`,
      dice: c.esito.dice ?? 'Controlla la chiave.',
      dove: 'stima',
    });
  }
  if (telefono && avvisi === false && a.pref.promemoria?.some(p => p.si))
    l.push({
      id: 'avvisi',
      t: 'I promemoria non possono arrivare',
      dice: 'Android ha tolto a Ciba il permesso delle notifiche.',
      dove: 'notifiche',
    });
  const sb = statoBand(a.a, oggi);
  // Dopo un mese non è un guasto: l'orologio non si usa più.
  if (telefono && a.pref.salute && sb && giorni(sb.ultimo, oggi) > 2 && giorni(sb.ultimo, oggi) < 31)
    l.push({
      id: 'band',
      t: 'La band non manda più dati',
      dice: `Gli ultimi sono di ${quantoFa(sb.ultimo, oggi)}: apri la sua app e sincronizza.`,
      dove: 'corpo',
    });
  for (const n of telefono ? a.nodi : [])
    if (n.visto && Date.now() - n.visto > 7 * 864e5)
      l.push({
        id: `n-${n.id}`,
        t: `${n.nome} non si vede da ${dette(Math.round((Date.now() - n.visto) / 864e5))}`,
        dice: 'Se non lo usi più, scollegalo. Altrimenti accendilo sulla stessa rete.',
        dove: 'dispositivi',
      });
  if (soloWeb && !esempio) {
    const segnati = new Set(a.a.tutte('pasto').map(p => p.d.giorno)).size;
    const da = a.pref.copiaFatta ? giorni(a.pref.copiaFatta, oggi) : null;
    if (segnati >= 5 && (da == null || da > 14))
      l.push({
        id: 'copia',
        t: da == null ? 'Non hai ancora una copia dei dati' : `L’ultima copia ha ${dette(da)}`,
        dice: 'Stanno solo in questo browser. Scaricane una: basta un tocco.',
        dove: 'dati',
      });
  }
  return l;
}
