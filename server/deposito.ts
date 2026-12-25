import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Archivio } from '../nucleo/calcoli.ts';
import { PROFILO_INIZIALE, type Riga } from '../nucleo/tipi.ts';

const TIPI = new Set([
  'pasto',
  'alimento',
  'peso',
  'attivita',
  'ricordo',
  'nota',
  'sorso',
  'lista',
  'giorno',
  'band',
  'profilo',
  'foto',
  'dispensa',
  'scarto',
  'ripete',
  'avanzo',
  'visto',
  'margine',
]);
export const idFotoValido = (id: string) => /^[a-zA-Z0-9-]{8,64}$/.test(id);

/** SQLite su disco, tutto in memoria per leggere. `seq` cresce a ogni modifica: è il segnalibro della sincronizzazione. */
export class Deposito {
  archivio = new Archivio();
  db: DatabaseSync;
  cartellaFoto: string;
  private seq = 0;
  private seqDi = new Map<string, number>();
  constructor(cartella: string) {
    mkdirSync(cartella, { recursive: true, mode: 0o700 });
    this.cartellaFoto = join(cartella, 'foto');
    mkdirSync(this.cartellaFoto, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(cartella, 'ciba.db'));
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS riga(t TEXT NOT NULL, id TEXT NOT NULL, agg INTEGER NOT NULL, via INTEGER NOT NULL DEFAULT 0, d TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY(t,id)) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS riga_seq ON riga(seq);`);
    for (const r of this.db.prepare('SELECT t,id,agg,via,d,seq FROM riga').all() as {
      t: string;
      id: string;
      agg: number;
      via: number;
      d: string;
      seq: number;
    }[]) {
      this.archivio.righe.set(`${r.t}/${r.id}`, {
        t: r.t,
        id: r.id,
        agg: r.agg,
        ...(r.via ? { via: true } : {}),
        d: JSON.parse(r.d),
      } as Riga);
      this.seqDi.set(`${r.t}/${r.id}`, r.seq);
      this.seq = Math.max(this.seq, r.seq);
    }
    if (!this.archivio.righe.has('profilo/io')) this.scrivi([{ t: 'profilo', id: 'io', agg: 0, d: PROFILO_INIZIALE }]);
  }
  get segnalibro() {
    return this.seq;
  }
  scrivi(righe: Riga[]): number {
    const st = this.db.prepare(
      'INSERT INTO riga(t,id,agg,via,d,seq) VALUES(?,?,?,?,?,?) ON CONFLICT(t,id) DO UPDATE SET agg=excluded.agg, via=excluded.via, d=excluded.d, seq=excluded.seq',
    );
    let n = 0;
    this.db.exec('BEGIN');
    try {
      for (const r of righe) {
        if (!valida(r) || !this.archivio.accogli(r)) continue;
        const k = `${r.t}/${r.id}`;
        this.seqDi.set(k, ++this.seq);
        st.run(r.t, r.id, r.agg, r.via ? 1 : 0, JSON.stringify(r.d), this.seq);
        n++;
      }
      this.db.exec('COMMIT');
      for (const r of righe)
        if (r?.t === 'foto' && r.via && idFotoValido(r.id) && this.archivio.righe.get(`foto/${r.id}`)?.via)
          rmSync(this.percorsoFoto(r.id), { force: true });
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return n;
  }
  dopo(seq: number): Riga[] {
    const out: Riga[] = [];
    for (const [k, s] of this.seqDi) if (s > seq) out.push(this.archivio.righe.get(k)!);
    return out;
  }
  percorsoFoto(id: string) {
    return join(this.cartellaFoto, `${id}.jpg`);
  }
  salvaFoto(id: string, dati: Buffer) {
    const f = this.percorsoFoto(id);
    if (existsSync(f)) return;
    writeFileSync(f + '.nuova', dati, { mode: 0o600 });
    renameSync(f + '.nuova', f);
  }
  leggiFoto(id: string) {
    const f = this.percorsoFoto(id);
    return idFotoValido(id) && existsSync(f) ? readFileSync(f) : null;
  }
}

function valida(r: Riga) {
  return (
    r &&
    TIPI.has(r.t) &&
    typeof r.id === 'string' &&
    r.id.length > 0 &&
    r.id.length < 200 &&
    Number.isFinite(r.agg) &&
    r.d &&
    typeof r.d === 'object' &&
    !Array.isArray(r.d) &&
    // Un pasto senza alimenti o senza giorno romperebbe le somme su tutti i dispositivi.
    (r.via || r.t !== 'pasto' || (Array.isArray(r.d.voci) && typeof r.d.giorno === 'string'))
  );
}
