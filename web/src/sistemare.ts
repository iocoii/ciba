// Le cose di Ciba che ogni tanto hanno bisogno di una persona: si vedono in Oggi e in cima alle Impostazioni, e le più serie arrivano come notifica.
// Se non ce ne sono non si vede niente. Un computer spento non è fra queste: Ciba non ne ha bisogno.
import { quantoFa, statoBand } from '../../nucleo/band.ts';
import { giornoDi, dataDi } from '../../nucleo/calcoli.ts';
import { LUNA, nomeCervello } from '../../nucleo/cervelli.ts';
import { doppioni } from '../../nucleo/doppioni.ts';
import type { App } from './stato.ts';
import type { Blocco } from './impostazioni.tsx';
import { diretto, esempio, soloWeb } from './vetrina.ts';
import { copia, nativo, telefono } from './guscio.ts';

export interface DaFare {
  id: string;
  t: string;
  dice: string;
  dove: Blocco;
  /** si vede anche in Oggi */ grave?: boolean;
  /** arriva anche come notifica, se Ciba è chiusa */ avvisa?: boolean;
  /** se si risolve con un tocco, senza aprire niente */ fai?: { nome: string; fai: () => Promise<unknown> };
  lascia?: { nome: string; fai: () => Promise<unknown> };
}
const giorni = (da: string, a: string) => Math.round((dataDi(a).getTime() - dataDi(da).getTime()) / 864e5);
const dette = (n: number) => (n === 1 ? 'un giorno' : `${n} giorni`);
const ROTTI: Record<string, string> = {
  chiave: 'rifiuta la chiave',
  quota: 'ha finito il credito o la quota',
  modello: 'non ha più quel modello',
};

export function daSistemare(a: App): DaFare[] {
  if (esempio) return [];
  const oggi = giornoDi(new Date());
  const l: DaFare[] = [];
  const usati = a.pronti();
  const rotti = usati.filter(c => c.esito && !c.esito.ok && ROTTI[c.esito.causa ?? '']);
  for (const c of rotti) {
    if (c.id === LUNA && diretto) continue;
    const tutti = rotti.length === usati.length;
    l.push({
      id: `c-${c.id}`,
      t: `${nomeCervello(c)} ${ROTTI[c.esito!.causa!]}`,
      dice: tutti
        ? 'Finché non si sistema, i messaggi restano in attesa. Non si perde niente.'
        : 'Intanto risponde quello di riserva.',
      dove: 'stima',
      grave: tutti,
      avvisa: tutti,
    });
  }
  const accesi = a.pref.promemoria?.some(p => p.si);
  if (telefono && a.tel && !a.tel.avvisi && accesi)
    l.push({
      id: 'avvisi',
      t: 'Le notifiche di Ciba sono bloccate',
      dice: 'I promemoria che hai scelto non possono arrivare.',
      dove: 'notifiche',
      grave: true,
      fai: { nome: 'Sblocca', fai: () => a.sbloccaAvvisi() },
      lascia: {
        nome: 'Non mi servono',
        fai: () => a.preferenze({ promemoria: a.pref.promemoria!.map(p => ({ ...p, si: false })) }),
      },
    });
  else if (telefono && accesi && (a.tel?.persi ?? 0) >= 2)
    l.push({
      id: 'persi',
      t: 'Il telefono ha fermato i promemoria',
      dice: 'Gli ultimi non sono arrivati: spegne le app chiuse per risparmiare batteria. Ti mostro dove si cambia.',
      dove: 'notifiche',
      grave: true,
    });
  const sb = statoBand(a.a, oggi);
  if (telefono && a.pref.salute && sb && giorni(sb.ultimo, oggi) > 2)
    l.push({
      id: 'band',
      t: `La band non manda dati da ${dette(giorni(sb.ultimo, oggi))}`,
      dice: `Gli ultimi sono di ${quantoFa(sb.ultimo, oggi)}. Apri la sua app e falla sincronizzare.`,
      dove: 'corpo',
      grave: true,
      avvisa: true,
      lascia: { nome: 'Non la uso più', fai: () => a.preferenze({ salute: false }) },
    });
  if (a.pref.istruzioniVecchie && a.pref.chat)
    l.push({
      id: 'istruzioni',
      t: 'La tua chat usa istruzioni vecchie',
      dice: 'Le stime arrivano senza le ultime cose, come il margine d’errore. Copia quelle nuove e incollale lì.',
      dove: 'formato',
      grave: true,
      fai: {
        nome: 'Copia le nuove',
        fai: async () => {
          await copia(a.prompt());
          await a.preferenze({ istruzioniVecchie: false });
          a.di('Copiate: incollale nella tua chat');
        },
      },
    });
  if (soloWeb) {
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
  const d = doppioni(a.a).length;
  if (d)
    l.push({
      id: 'doppioni',
      t: d === 1 ? 'Un alimento è scritto in due modi' : `${d} alimenti sono scritti in due modi`,
      dice: 'Unirli rende più giusti i grafici e i tuoi soliti.',
      dove: 'dati',
    });
  return l;
}
/** Le notifiche sono un permesso, ma si spengono anche dalle impostazioni di Android: se chiederlo non basta, si apre quella pagina. */
export const chiediAvvisi = async () => {
  const x = await nativo<{ si?: boolean }>('permessoAvvisi').catch(() => ({ si: false }));
  const s = await nativo<{ avvisi: boolean }>('comeSfondo');
  if (x?.si === false || !s.avvisi) await nativo('apri', { cosa: 'avvisi' });
};
