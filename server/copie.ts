// Una copia al giorno di tutto l'archivio, in un formato che si riapre da Impostazioni → Apri un file. Le foto stanno già accanto, come file.
import { existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Deposito } from './deposito.ts';
import { giornoDi } from '../nucleo/calcoli.ts';

export function copiaGiornaliera(dep: Deposito, cartella: string, adesso = new Date()): boolean {
  const d = join(cartella, 'copie');
  const oggi = giornoDi(adesso);
  const ultima = join(d, 'ciba-ultima.json');
  if (existsSync(ultima) && giornoDi(statSync(ultima).mtime) === oggi) return false;
  if (!dep.archivio.tutte('pasto').length) return false;
  mkdirSync(d, { recursive: true, mode: 0o700 });
  const testo = JSON.stringify({ ciba_copia: 1, righe: [...dep.archivio.righe.values()] });
  // Prima il file nuovo, poi il nome: una copia interrotta a metà non rovina quella di ieri.
  for (const f of [ultima, join(d, `ciba-${oggi.slice(0, 7)}.json`)]) {
    writeFileSync(f + '.nuova', testo, { mode: 0o600 });
    renameSync(f + '.nuova', f);
  }
  return true;
}
