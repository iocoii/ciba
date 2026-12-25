// Codici a barre dei prodotti: lettura delle righe di un'immagine (EAN-13, UPC-A, EAN-8) e valori da Open Food Facts.
import { ALLERGENI } from './persona.ts';
import type { Alimento, Valori } from './tipi.ts';

const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(s => [...s].map(Number));
const PARI = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
export const controllo = (c: string) => {
  const d = [...c].map(Number);
  const u = d.pop()!;
  return (10 - (d.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 === u;
};
/** La cifra che somiglia di più a quattro strisce, e quanto ci somiglia. G è L letto al contrario. */
function cifra(r: number[], i: number, versi: 'LG' | 'L'): { n: number; g: boolean; e: number } {
  const t = r[i] + r[i + 1] + r[i + 2] + r[i + 3];
  let m = { n: -1, g: false, e: 9 };
  for (let n = 0; n < 10; n++)
    for (const g of versi === 'LG' ? [false, true] : [false]) {
      let e = 0;
      for (let k = 0; k < 4; k++) e += Math.abs((r[i + k] / t) * 7 - (g ? L[n][3 - k] : L[n][k]));
      if (e < m.e) m = { n, g, e };
    }
  return m;
}
const guardia = (r: number[], i: number, q: number, modulo?: number) => {
  let t = 0;
  for (let k = 0; k < q; k++) t += r[i + k] ?? 0;
  const m = modulo ?? t / q;
  for (let k = 0; k < q; k++) if (Math.abs((r[i + k] ?? 0) / m - 1) > 0.6) return 0;
  return m;
};
/** Legge una riga di luminosità (0-255). Restituisce il codice solo se la cifra di controllo torna. */
export function leggiRiga(l: ArrayLike<number>): string | null {
  // Soglia che segue la luce: media fra il più chiaro e il più scuro lì attorno.
  const n = l.length,
    F = Math.max(8, Math.round(n / 24));
  const buio = new Uint8Array(n);
  for (let b = 0; b < n; b += F) {
    let lo = 255,
      hi = 0;
    for (let i = Math.max(0, b - F); i < Math.min(n, b + 2 * F); i++) {
      if (l[i] < lo) lo = l[i];
      if (l[i] > hi) hi = l[i];
    }
    const s = (lo + hi) / 2;
    for (let i = b; i < Math.min(n, b + F); i++) buio[i] = hi - lo > 26 && l[i] < s ? 1 : 0;
  }
  const r: number[] = [];
  let ora = 0,
    q = 0;
  for (let i = 0; i < n; i++) {
    if (buio[i] === ora) q++;
    else {
      r.push(q);
      ora = buio[i];
      q = 1;
    }
  }
  r.push(q);
  for (const righe of [r, r.length % 2 ? [...r].reverse() : [...r, 0].reverse()])
    for (let i = 1; i + 58 < righe.length + 16; i += 2) {
      const m = guardia(righe, i, 3);
      if (!m || righe[i - 1] < m * 4) continue;
      for (const cifre of [6, 4]) {
        const c0 = i + 3,
          centro = c0 + cifre * 4,
          d0 = centro + 5,
          fine = d0 + cifre * 4;
        if (fine + 3 > righe.length || !guardia(righe, centro, 5, m) || !guardia(righe, fine, 3, m)) continue;
        let testo = '',
          parita = '',
          male = 0;
        for (let k = 0; k < cifre; k++) {
          const x = cifra(righe, c0 + k * 4, cifre === 6 ? 'LG' : 'L');
          testo += x.n;
          parita += x.g ? 'G' : 'L';
          male = Math.max(male, x.e);
        }
        for (let k = 0; k < cifre; k++) {
          const x = cifra(righe, d0 + k * 4, 'L');
          testo += x.n;
          male = Math.max(male, x.e);
        }
        if (male > 1.7) continue;
        if (cifre === 6) {
          const p = PARI.indexOf(parita);
          if (p < 0) continue;
          testo = p + testo;
        }
        if (controllo(testo)) return testo;
      }
    }
  return null;
}
/** Prova molte righe dell'immagine, in orizzontale e in verticale. */
export function leggiImmagine(px: Uint8ClampedArray, w: number, h: number): string | null {
  const lum = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return (px[i] * 3 + px[i + 1] * 6 + px[i + 2]) / 10;
  };
  const passi = 17;
  for (let k = 0; k < passi; k++) {
    const f = 0.5 + ((k % 2 ? 1 : -1) * Math.ceil(k / 2)) / (passi + 3);
    const y = Math.round(f * (h - 1));
    const riga = new Float32Array(w);
    for (let x = 0; x < w; x++) riga[x] = (lum(x, y) + lum(x, Math.min(h - 1, y + 1)) + lum(x, Math.max(0, y - 1))) / 3;
    const c = leggiRiga(riga);
    if (c) return c;
    const x = Math.round(f * (w - 1));
    const col = new Float32Array(h);
    for (let j = 0; j < h; j++) col[j] = (lum(x, j) + lum(Math.min(w - 1, x + 1), j) + lum(Math.max(0, x - 1), j)) / 3;
    const d = leggiRiga(col);
    if (d) return d;
  }
  return null;
}

export interface Prodotto {
  d: Alimento;
  porzione: number | null;
  confezione: number | null;
}
export const urlProdotto = (c: string) =>
  `https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=product_name,product_name_it,brands,nutriments,serving_quantity,product_quantity,product_quantity_unit,categories_tags,allergens_tags`;
/** La scheda di Open Food Facts nei nostri campi. I valori sono per 100 g o per 100 ml, quelli che mancano restano sconosciuti. */
export function daOpenFoodFacts(codice: string, x: unknown): Prodotto | null {
  const p = (x as { product?: Record<string, unknown> })?.product;
  if (!p) return null;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const q = (k: string, m = 1) => {
    const v = Number(n[`${k}_100g`]);
    return n[`${k}_100g`] != null && Number.isFinite(v) && v >= 0 ? Math.round(v * m * 1000) / 1000 : undefined;
  };
  const kj = q('energy-kj') ?? q('energy');
  const v: Record<string, number | undefined> = {
    energia_kcal: q('energy-kcal') ?? (kj != null ? Math.round(kj / 4.184) : undefined),
    proteine_g: q('proteins'),
    carboidrati_g: q('carbohydrates'),
    zuccheri_g: q('sugars'),
    grassi_g: q('fat'),
    saturi_g: q('saturated-fat'),
    fibra_g: q('fiber'),
    alcol_g: q('alcohol', 0.789),
    calcio_mg: q('calcium', 1000),
    ferro_mg: q('iron', 1000),
    magnesio_mg: q('magnesium', 1000),
    potassio_mg: q('potassium', 1000),
    zinco_mg: q('zinc', 1000),
    sodio_mg: q('sodium', 1000) ?? q('salt', 400),
    vitamina_a_ug: q('vitamin-a', 1e6),
    vitamina_c_mg: q('vitamin-c', 1000),
    vitamina_d_ug: q('vitamin-d', 1e6),
    vitamina_b12_ug: q('vitamin-b12', 1e6),
    folato_ug: q('vitamin-b9', 1e6),
    caffeina_mg: q('caffeine', 1000),
  };
  const al = ALLERGENI.filter(z => ((p.allergens_tags as string[] | undefined) ?? []).includes(`en:${z.off}`)).map(
    z => z.k,
  );
  const per100 = Object.fromEntries(Object.entries(v).filter(([, y]) => y != null)) as Valori;
  const nome = String(p.product_name_it || p.product_name || '').trim();
  const marca = String(p.brands ?? '')
    .split(',')[0]
    .trim();
  if (!nome && !marca) return null;
  const num = (y: unknown) => {
    const z = Number(y);
    return z > 0 && z < 5000 ? Math.round(z) : null;
  };
  return {
    d: {
      nome: marca && !nome.toLowerCase().includes(marca.toLowerCase()) ? `${nome} ${marca}`.trim() : nome,
      per100,
      fonte: 'etichetta',
      codice,
      ...(al.length ? { allergeni: al } : {}),
      ...((p.categories_tags as string[] | undefined)?.some(c => /beverages|drinks/.test(c)) ? { bevanda: true } : {}),
      ...(String(p.product_quantity_unit ?? '').toLowerCase() === 'ml' ? { liquido: true } : {}),
    },
    porzione: num(p.serving_quantity),
    confezione: num(p.product_quantity),
  };
}
/** Le strisce di un codice, da disegnare: serve alle prove. */
export function strisce(c: string): number[] {
  const o: number[] = [1, 1, 1];
  const p = PARI[Number(c[0])];
  for (let i = 0; i < 6; i++) {
    const x = L[Number(c[i + 1])];
    o.push(...(p[i] === 'G' ? [...x].reverse() : x));
  }
  o.push(1, 1, 1, 1, 1);
  for (let i = 7; i < 13; i++) o.push(...L[Number(c[i])]);
  o.push(1, 1, 1);
  return o;
}
