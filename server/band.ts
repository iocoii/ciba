// I dati del corpo da un file che si aggiorna da solo (`fileBand`): qui diventano righe di Ciba.
import { existsSync, readFileSync, statSync } from 'node:fs';
import type { Riga } from '../nucleo/tipi.ts';
import type { Deposito } from './deposito.ts';
import { righeBand } from '../nucleo/band.ts';

let ultimo = 0;
export const ripartiBand = () => {
  ultimo = 0;
};
export function importaBand(dep: Deposito, file: string): number {
  if (!file || !existsSync(file)) return 0;
  const m = statSync(file).mtimeMs;
  if (m === ultimo) return 0;
  let righe: Riga<'band'>[];
  try {
    righe = righeBand(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return 0;
  }
  ultimo = m;
  return dep.scrivi(righe.filter(r => JSON.stringify(dep.archivio.prendi('band', r.id)?.d) !== JSON.stringify(r.d)));
}
