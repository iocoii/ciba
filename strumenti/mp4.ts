// Un mp4 con una sola traccia H.264 a passo costante: il minimo che ogni telefono sa aprire.
const n4 = (...x: number[]) => Buffer.concat(x.map(v => (b => (b.writeUInt32BE(v >>> 0), b))(Buffer.alloc(4))));
const n2 = (...x: number[]) => Buffer.concat(x.map(v => (b => (b.writeUInt16BE(v), b))(Buffer.alloc(2))));
const box = (t: string, ...c: Buffer[]) => {
  const d = Buffer.concat(c);
  return Buffer.concat([n4(d.length + 8), Buffer.from(t, 'latin1'), d]);
};
const piena = (t: string, v: number, ...c: Buffer[]) => box(t, n4(v), ...c);
const MATRICE = n4(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

export function mp4(o: {
  l: number;
  a: number;
  fps: number;
  avcC: Buffer;
  pezzi: { dati: Buffer; chiave: boolean }[];
}) {
  const n = o.pezzi.length,
    scala = o.fps * 1000,
    durata = n * 1000;
  const ftyp = box('ftyp', Buffer.from('isom'), n4(512), Buffer.from('isomiso2avc1mp41'));
  const dati = Buffer.concat(o.pezzi.map(p => p.dati));
  const moov = (inizio: number) =>
    box(
      'moov',
      piena('mvhd', 0, n4(0, 0, scala, durata, 0x10000), n2(0x100, 0), n4(0, 0), MATRICE, n4(0, 0, 0, 0, 0, 0, 2)),
      box(
        'trak',
        piena('tkhd', 3, n4(0, 0, 1, 0, durata, 0, 0), n2(0, 0, 0, 0), MATRICE, n4(o.l << 16, o.a << 16)),
        box(
          'mdia',
          piena('mdhd', 0, n4(0, 0, scala, durata), n2(0x55c4, 0)),
          piena('hdlr', 0, n4(0), Buffer.from('vide'), n4(0, 0, 0), Buffer.from('Video\0')),
          box(
            'minf',
            piena('vmhd', 1, n2(0, 0, 0, 0)),
            box('dinf', piena('dref', 0, n4(1), piena('url ', 1))),
            box(
              'stbl',
              piena(
                'stsd',
                0,
                n4(1),
                box(
                  'avc1',
                  n4(0),
                  n2(0, 1),
                  n4(0, 0, 0, 0),
                  n2(o.l, o.a),
                  n4(0x480000, 0x480000, 0),
                  n2(1),
                  Buffer.alloc(32),
                  n2(24, 0xffff),
                  box('avcC', o.avcC),
                ),
              ),
              piena('stts', 0, n4(1, n, 1000)),
              piena(
                'stss',
                0,
                n4(o.pezzi.filter(p => p.chiave).length, ...o.pezzi.flatMap((p, i) => (p.chiave ? [i + 1] : []))),
              ),
              piena('stsc', 0, n4(1, 1, n, 1)),
              piena('stsz', 0, n4(0, n, ...o.pezzi.map(p => p.dati.length))),
              piena('stco', 0, n4(1, inizio)),
            ),
          ),
        ),
      ),
    );
  const testa = ftyp.length + moov(0).length + 8;
  return Buffer.concat([ftyp, moov(testa), box('mdat', dati)]);
}
