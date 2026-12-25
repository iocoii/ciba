// Ricava nucleo/tabella.json dalla tabella CIQUAL 2020 (Anses, Licence Ouverte Etalab): si lancia solo se cambia la fonte.
// node strumenti/tabella.ts <ffis.db>
import { DatabaseSync } from 'node:sqlite';
import { writeFileSync } from 'node:fs';
import { NUTRIENTI, type Nutriente } from '../nucleo/tipi.ts';
const db = new DatabaseSync(process.argv[2], { readOnly: true });
const C: Partial<Record<Nutriente, number>> = {
  energia_kcal: 328,
  proteine_g: 25000,
  carboidrati_g: 31000,
  zuccheri_g: 32000,
  grassi_g: 40000,
  saturi_g: 40302,
  fibra_g: 34100,
  alcol_g: 60000,
  calcio_mg: 10200,
  ferro_mg: 10260,
  magnesio_mg: 10120,
  potassio_mg: 10190,
  zinco_mg: 10300,
  sodio_mg: 10110,
  vitamina_c_mg: 55100,
  vitamina_d_ug: 52100,
  vitamina_b12_ug: 56600,
  folato_ug: 56700,
};
const val = new Map<string, number>();
for (const r of db
  .prepare('select food_code f, component_code c, value v, raw_value w from composition_value')
  .all() as { f: string; c: string; v: number | null; w: string }[]) {
  const w = r.w.trim();
  const v = r.v ?? (w === 'traces' ? 0 : w.startsWith('<') ? Number(w.slice(1).trim().replace(',', '.')) / 2 : null);
  if (v != null && Number.isFinite(v)) val.set(`${r.f}/${r.c}`, v);
}
const it = new Map<string, string>();
for (const r of db.prepare('select food_code f, name_it n from food_alias_it').all() as { f: string; n: string }[])
  if (!it.has(String(r.f))) it.set(String(r.f), r.n.replace(/\s*\(.*$/, ''));
const chiavi = NUTRIENTI.map(n => n.k).filter(k => k !== 'caffeina_mg');
const t = (x: number) => Number(x.toPrecision(3));
const righe: unknown[] = [];
for (const f of db.prepare('select food_code f, name_en n from composition_food order by food_code').all() as {
  f: string;
  n: string;
}[]) {
  const g = (c: number | undefined) => val.get(`${f.f}/${c}`);
  const v = chiavi.map(k => {
    if (k === 'vitamina_a_ug') {
      const r = g(51200),
        b = g(51330);
      return r == null && b == null ? null : t((r ?? 0) + (b ?? 0) / 6);
    }
    let x = g(C[k]);
    if (k === 'energia_kcal' && x == null) {
      x = g(333);
      const p = g(25000),
        c = g(31000),
        l = g(40000);
      if (x == null && p != null && c != null && l != null)
        x = 4 * p + 4 * c + 9 * l + 2 * (g(34100) ?? 0) + 7 * (g(60000) ?? 0);
    }
    return x == null ? null : t(x);
  });
  if (v[0] != null && v[1] != null) righe.push([Number(f.f), f.n, it.get(String(f.f)) ?? 0, ...v]);
}
writeFileSync(new URL('../nucleo/tabella.json', import.meta.url), JSON.stringify({ chiavi, righe }));
console.log(righe.length, 'alimenti');
