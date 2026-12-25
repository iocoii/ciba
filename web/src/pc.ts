// Quello che si può chiedere al computer quando l'app è aperta nel suo browser.
import type { Cervello } from '../../nucleo/cervelli.ts';
import { rete } from './guscio.ts';

export interface StatoPc {
  nome: string;
  band?: boolean;
  locale: boolean;
  cervelli: Cervello[];
  codex: { modello: string; sforzo: string; /** Codex è installato su questo computer */ ce?: boolean };
  nodi?: { nome: string; url: string; vivo?: boolean; visto?: number }[];
}
export const chiama = async <T>(p: string, corpo?: unknown): Promise<T> => {
  const x = await rete({
    url: location.origin + p,
    metodo: corpo ? 'POST' : 'GET',
    intestazioni: { 'content-type': 'application/json' },
    corpo: corpo ? JSON.stringify(corpo) : undefined,
  });
  const d = JSON.parse(x.testo);
  if (x.stato !== 200) throw new Error(d.errore ?? 'Non riesco');
  return d as T;
};
