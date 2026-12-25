// Due modi per non riscrivere sempre le stesse cose: quello che si segna da solo nei giorni scelti, e gli avanzi già pronti.
import type { Archivio } from './calcoli.ts';
import { dataDi, giornoDi, momentoDa, oraDi, spostaGiorno } from './calcoli.ts';
import type { Avanzo, Riga } from './tipi.ts';

/** Una riga nata da sola si riconosce dall'id. Il giorno sta nell'id, quindi ogni dispositivo fa la stessa riga e non due. */
export const daSola = (id: string) => id.startsWith('rip-');
/** Da quale abitudine viene: aprendo il caffè di oggi si cambia quella di sempre. */
export const radiceRip = (id: string) => (daSola(id) ? id.slice(4, -11) : id);

/**
 * Le righe da scrivere adesso. Solo oggi e ieri: se l'app resta chiusa per settimane non deve inventare settimane di pasti.
 * L'istante è quello previsto e non quello in cui si scrive: così una cancellazione è sempre più recente e la riga non torna.
 */
export function daSegnare(a: Archivio, adesso = new Date()): Riga[] {
  const oggi = giornoDi(adesso),
    ora = oraDi(adesso);
  return a.tutte('ripete').flatMap(({ id, d }) =>
    [spostaGiorno(oggi, -1), oggi].flatMap((g): Riga[] => {
      if (g < d.dal || !d.giorni.includes(dataDi(g).getDay()) || (g === oggi && d.ora > ora)) return [];
      const k = `rip-${id}-${g}`;
      if (a.righe.has(`${d.voci ? 'pasto' : 'sorso'}/${k}`)) return [];
      const q = dataDi(g);
      q.setHours(Number(d.ora.slice(0, 2)), Number(d.ora.slice(3, 5)), 0, 0);
      const agg = q.getTime();
      // Se quel giorno l'hai già segnato a mano non serve una seconda volta.
      if (d.voci) {
        const m = d.momento ?? momentoDa(d.ora),
          f = d.voci
            .map(v => v.alimento)
            .sort()
            .join('|');
        return a.pastiDel(g).some(
          p =>
            p.d.momento === m &&
            p.d.voci
              .map(v => v.alimento)
              .sort()
              .join('|') === f,
        )
          ? []
          : [
              {
                t: 'pasto',
                id: k,
                agg,
                d: {
                  giorno: g,
                  ora: d.ora,
                  momento: m,
                  titolo: d.titolo,
                  voci: d.voci,
                  domanda: null,
                  fonte: { tipo: 'ripetuto' },
                  creato: agg,
                },
              },
            ];
      }
      const min = (o: string) => Number(o.slice(0, 2)) * 60 + Number(o.slice(3, 5));
      return a
        .tutte('sorso')
        .some(s => s.d.giorno === g && s.d.nome === d.titolo && Math.abs(min(s.d.ora) - min(d.ora)) <= 120)
        ? []
        : [
            {
              t: 'sorso',
              id: k,
              agg,
              d: {
                giorno: g,
                ora: d.ora,
                nome: d.titolo,
                ml: d.ml ?? 0,
                ...(d.caffeina_mg != null ? { caffeina_mg: d.caffeina_mg } : {}),
              },
            },
          ];
    }),
  );
}

/** Gli avanzi ancora buoni, prima quelli più vecchi. Dopo quattro giorni spariscono da soli. */
export function avanzi(a: Archivio, oggi = giornoDi(new Date())): { id: string; d: Avanzo; resta: number }[] {
  return a
    .tutte('avanzo')
    .filter(r => !a.righe.get(`pasto/${r.id}`)?.via)
    .map(r => ({
      id: r.id,
      d: r.d,
      resta: r.d.dura - Math.round((dataDi(oggi).getTime() - dataDi(r.d.giorno).getTime()) / 864e5),
    }))
    .filter(x => x.d.porzioni > 0 && x.resta > 0 && x.d.giorno <= oggi)
    .sort((x, y) => x.resta - y.resta);
}
