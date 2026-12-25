// La lista da portare al supermercato. Una cosa ci sta una volta sola, e quando risulta comprata esce da sé.
import { tn } from './lingua.ts';
import { giornoDi, spostaGiorno, type Archivio } from './calcoli.ts';
import { compra, inCasa, stessaCosa } from './dispensa.ts';
import { gruppoDi, suScaffale, type Gruppo } from './scaffale.ts';
import { slug } from './applica.ts';
import type { DaComprare, Riga } from './tipi.ts';

/** Nell'ordine in cui di solito si incontrano entrando. */
export const REPARTI = [
  { k: 'orto', nome: 'Frutta e verdura' },
  { k: 'dispensa', nome: 'Pane e dispensa' },
  { k: 'carne', nome: 'Carne e pesce' },
  { k: 'frigo', nome: 'Banco frigo' },
  { k: 'altro', nome: 'Altro' },
] as const;
export type Reparto = (typeof REPARTI)[number]['k'];
const DOVE: Partial<Record<Gruppo, Reparto>> = {
  frutta: 'orto',
  verdura: 'orto',
  cereali: 'dispensa',
  legumi: 'dispensa',
  noci: 'dispensa',
  condimenti: 'dispensa',
  dolci: 'dispensa',
  carne: 'carne',
  pesce: 'carne',
  latticini: 'frigo',
  uova: 'frigo',
  salumi: 'frigo',
};
export function repartoDi(nome: string): Reparto {
  const g = gruppoDi(nome);
  // Il pesce in scatola sta con le scatole, non al banco.
  if (/scatol|barattol|surgelat/i.test(nome) || suScaffale(nome)?.dove === 'dispensa')
    return /surgelat/i.test(nome) ? 'frigo' : g === 'frutta' || g === 'verdura' ? 'orto' : 'dispensa';
  if (g === 'pesce' && /tonn|alic|acciug/i.test(nome)) return 'dispensa';
  return DOVE[g] ?? 'altro';
}
type R = Riga<'lista'>;
export function lista(a: Archivio): { reparti: { k: Reparto; nome: string; righe: R[] }[]; presi: R[]; tutte: R[] } {
  const tutte = a.tutte('lista').sort((x, y) => x.d.creato - y.d.creato || x.id.localeCompare(y.id));
  const da = tutte.filter(r => !r.d.preso);
  return {
    tutte,
    presi: tutte.filter(r => r.d.preso),
    reparti: REPARTI.map(p => ({ ...p, righe: da.filter(r => repartoDi(r.d.nome) === p.k) })).filter(
      p => p.righe.length,
    ),
  };
}
/** Le righe da scrivere per aggiungere. L'id viene dal nome: due telefoni che aggiungono il latte ne fanno uno solo. */
export function aggiungiALista(
  a: Archivio,
  cose: { nome: string; grammi?: number; perche?: string }[],
  adesso = Date.now(),
): R[] {
  return cose.flatMap((c, i) => {
    const id = slug(c.nome);
    const gia = a.prendi('lista', id);
    if (gia && !gia.d.preso) return [];
    const d: DaComprare = {
      nome: c.nome.trim(),
      creato: adesso + i,
      ...(c.grammi ? { grammi: Math.round(c.grammi) } : {}),
      ...(c.perche ? { perche: c.perche } : {}),
    };
    return [{ t: 'lista' as const, id, agg: Math.max(adesso, (a.righe.get(`lista/${id}`)?.agg ?? 0) + 1), d }];
  });
}
/** Finita la spesa: quello che è nel carrello entra in casa e lascia la lista. */
export function dalCarrello(
  a: Archivio,
  nuovoId: () => string,
  giorno: string,
  ora: string,
  adesso = Date.now(),
): Riga[] {
  return lista(a).presi.flatMap((r): Riga[] => [
    { t: 'dispensa', id: nuovoId(), agg: adesso, d: compra(r.d.nome, giorno, ora, { grammi: r.d.grammi }) },
    { ...r, via: true, agg: Math.max(adesso, r.agg + 1) },
  ]);
}
/** Comprato in un altro modo, per esempio con lo scontrino: le stesse cose escono dalla lista. */
export function giaComprate(a: Archivio, nomi: string[], adesso = Date.now()): R[] {
  return a
    .tutte('lista')
    .filter(r => nomi.some(n => stessaCosa(n, r.d.nome)))
    .map(r => ({ ...r, via: true, agg: Math.max(adesso, r.agg + 1) }));
}
/** Le cose che compra di solito e che ormai dovrebbero essere finite. Almeno due volte in due mesi: una sola può essere stata un caso. */
export function daRicomprare(a: Archivio, adesso = new Date(), quante = 6): { nome: string; volte: number }[] {
  const oggi = giornoDi(adesso);
  const da = spostaGiorno(oggi, -60);
  const casa = inCasa(a, adesso).filter(c => c.certo >= 0.32);
  const inLista = a.tutte('lista');
  const gruppi: { nome: string; giorni: Set<string>; ultimo: string }[] = [];
  for (const r of a.tutte('dispensa').sort((x, y) => y.d.giorno.localeCompare(x.d.giorno))) {
    if (r.d.giorno < da) continue;
    const g = gruppi.find(x => stessaCosa(x.nome, r.d.nome));
    if (g) g.giorni.add(r.d.giorno);
    else gruppi.push({ nome: r.d.nome, giorni: new Set([r.d.giorno]), ultimo: r.d.giorno });
  }
  return gruppi
    .filter(
      g =>
        g.giorni.size >= 2 &&
        g.ultimo < oggi &&
        !casa.some(c => stessaCosa(c.d.nome, g.nome)) &&
        !inLista.some(r => stessaCosa(r.d.nome, g.nome)),
    )
    .sort((x, y) => y.giorni.size - x.giorni.size || y.ultimo.localeCompare(x.ultimo))
    .slice(0, quante)
    .map(g => ({ nome: g.nome, volte: g.giorni.size }));
}
export const listaDaCopiare = (a: Archivio) =>
  lista(a)
    .reparti.map(
      p =>
        `${p.nome}\n${p.righe.map(r => `- ${tn(r.d.nome)}${r.d.grammi ? `, ${r.d.grammi >= 1000 ? `${String(r.d.grammi / 1000).replace('.', ',')} kg` : `${r.d.grammi} g`}` : ''}`).join('\n')}`,
    )
    .join('\n\n');
