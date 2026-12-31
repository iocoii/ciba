// Una copia al giorno di tutto l'archivio, in un formato che si riapre da Impostazioni → Apri un file. Le foto stanno già accanto, come file.
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Deposito } from './deposito.ts';
import { giornoDi } from '../nucleo/calcoli.ts';

const quante = (f: string) => {
  try {
    return (JSON.parse(readFileSync(f, 'utf8')) as { righe: unknown[] }).righe.length;
  } catch {
    return 0;
  }
};
/** Le righe tolte restano come segno, quindi un diario può solo crescere: se la copia che c'è ne ha di più non si tocca, e la nuova va accanto con un numero. */
const posto = (d: string, nome: string, righe: number) => {
  for (let n = 1; ; n++) {
    const f = join(d, `${nome}${n > 1 ? `-${n}` : ''}.json`);
    if (quante(f) <= righe) return f;
  }
};

export function copiaGiornaliera(dep: Deposito, cartella: string, adesso = new Date()): boolean {
  const d = join(cartella, 'copie');
  const oggi = giornoDi(adesso);
  const righe = [...dep.archivio.righe.values()];
  const ultima = posto(d, 'ciba-ultima', righe.length);
  if (existsSync(ultima) && giornoDi(statSync(ultima).mtime) === oggi) return false;
  if (!dep.archivio.tutte('pasto').length) return false;
  mkdirSync(d, { recursive: true, mode: 0o700 });
  const testo = JSON.stringify({ ciba_copia: 1, righe });
  // Prima il file nuovo, poi il nome: una copia interrotta a metà non rovina quella di ieri.
  for (const f of [ultima, posto(d, `ciba-${oggi.slice(0, 7)}`, righe.length)]) {
    writeFileSync(f + '.nuova', testo, { mode: 0o600 });
    renameSync(f + '.nuova', f);
  }
  return true;
}
