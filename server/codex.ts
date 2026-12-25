import { ErroreMotore, type Richiesta } from '../nucleo/motori.ts';
export interface ConfigCodex {
  modello: string;
  sforzo: string;
}
export async function chiediCodex(_c: ConfigCodex, _r: Richiesta): Promise<string> {
  throw new ErroreMotore('assente', 'Imposta un provider API.');
}
