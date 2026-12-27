// Mette le lingue nell'app senza toccare i sorgenti: ogni testo italiano che sta nel dizionario diventa una chiamata a __t().
//   node strumenti/lingue.ts   dice quali testi visibili non hanno traduzione, ed esce con un errore se ce ne sono
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';
// @ts-ignore: non ha tipi, e serve solo a compilare
import * as babel from 'prettier/plugins/babel';

const QUI = join(import.meta.dirname, '..');
type Voci = Record<string, Record<string, string>>;
const leggi = (f: string): Voci => JSON.parse(readFileSync(join(QUI, 'traduzioni', f), 'utf8'));
export const DIZIONARIO: Voci = leggi('dizionario.json');
export const NOMI: Voci = leggi('nomi.json');
/** Parole sole e minuscole («più», «giorno»): nel codice possono essere anche un nome interno. Si traducono dove si leggono, e nei file elencati qui. */
const PAROLE: Record<string, string[]> = JSON.parse(readFileSync(join(QUI, 'traduzioni/parole.json'), 'utf8'));
const sola = (k: string) => /^[a-zà-ù’'-]+$/.test(k);

/** Parole che finiscono nei dati: tradotte lì, «Acqua» non sarebbe più acqua. Si mostrano con tn(). */
const DATI = new Set(['Acqua', 'Espresso', 'Moka', 'Tè', 'Deca']);
const DATI_IN: Record<string, string[]> = { 'nucleo/bere.ts': ['Caffeina'] };
const ATTRIBUTI = new Set(['aria-label', 'title', 'placeholder', 'alt', 'aria-valuetext', 'aria-description']);
const NON_TESTO = new Set(
  'className id type cosa key role htmlFor name style inputMode rel target href src accept capture autoComplete enterKeyHint viewBox d x y fill stroke tinta k c tipo textAnchor transform'.split(
    ' ',
  ),
);
const norma = (s: string) => s.replace(/\s+/g, ' ').trim();
// Gli spazi attorno a un testo contano: «di » prima di un numero.
const bordi = (s: string) => [/^\s*/.exec(s)![0] && ' ', /\S\s+$/.test(s) ? ' ' : ''] as const;
// biome-ignore lint: l'albero di Babel non ha tipi qui
type N = any;

/** Come React legge il testo fra due tag: gli a capo spariscono, gli spazi in mezzo a una riga restano. */
function testoJsx(s: string) {
  const r = s.split(/\r?\n/);
  return r
    .map((x, i) => (i ? x.trimStart() : x))
    .map((x, i) => (i < r.length - 1 ? x.trimEnd() : x))
    .filter((x, i, l) => x || l.length === 1)
    .join(' ');
}
export async function traduci(src: string, file: string, manca?: (k: string, riga: number) => void) {
  const ast: N = await (babel as N).parsers['babel-ts'].parse(src, { filepath: file });
  const mod: { da: number; a: number; t: string }[] = [];
  const usa = new Set<string>();
  const inizio = (n: N) => n.start ?? n.range[0],
    fine = (n: N) => n.end ?? n.range[1];
  const cambia = (da: number, a: number, t: string) => mod.push({ da, a, t });
  const dati = new Set([...DATI, ...(DATI_IN[file] ?? [])]);
  const stringa = (n: N, v: string, jsx: boolean, visibile = jsx) => {
    const k = norma(v);
    if (v === 'it-IT') {
      usa.add('LOCALE');
      return cambia(inizio(n), fine(n), jsx ? '{LOCALE}' : 'LOCALE');
    }
    if (dati.has(k)) return;
    if (sola(k) && !visibile && !PAROLE[k]?.includes(file)) return;
    if (!(k in DIZIONARIO)) return manca?.(k, n.loc?.start.line);
    usa.add('__t');
    const [p, d] = bordi(v);
    const e = `${p ? '" "+' : ''}__t(${JSON.stringify(k)})${d ? '+" "' : ''}`;
    cambia(inizio(n), fine(n), jsx ? `{${e}}` : p || d ? `(${e})` : e);
  };
  const visita = (n: N, su: N, visibile: boolean): void => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(x => visita(x, su, visibile));
    const t: string | undefined = n.type;
    if (!t) return;
    if (/^TS/.test(t)) {
      if (n.expression) visita(n.expression, n, visibile);
      return;
    }
    switch (t) {
      case 'ImportDeclaration':
      case 'ExportAllDeclaration':
      case 'RegExpLiteral':
      case 'ImportExpression':
        return;
      case 'JSXText': {
        const v = testoJsx(n.value);
        if (!norma(v)) return;
        const k = norma(v);
        if (!(k in DIZIONARIO)) return manca?.(k, n.loc?.start.line);
        usa.add('__t');
        const p = /^\s/.test(v) ? '" "+' : '',
          d = /\s$/.test(v) ? '+" "' : '';
        return cambia(inizio(n), fine(n), `{${p}__t(${JSON.stringify(k)})${d}}`);
      }
      case 'JSXAttribute': {
        const nome = n.name?.name;
        if (NON_TESTO.has(nome) && !ATTRIBUTI.has(nome)) {
          // Dentro className non ci sono testi, ma un'espressione può contenere altri elementi.
          return;
        }
        if (n.value?.type === 'StringLiteral' || n.value?.type === 'Literal')
          return stringa(n.value, n.value.value, true);
        return visita(n.value, n, true);
      }
      case 'StringLiteral':
        return stringa(n, n.value, false, visibile);
      case 'Literal':
        return typeof n.value === 'string' ? stringa(n, n.value, false, visibile) : undefined;
      case 'JSXExpressionContainer':
        return visita(n.expression, n, su?.type !== 'JSXAttribute' || ATTRIBUTI.has(su.name?.name));
      case 'ConditionalExpression':
        visita(n.test, n, false);
        visita(n.consequent, n, visibile);
        return visita(n.alternate, n, visibile);
      case 'LogicalExpression':
        visita(n.left, n, n.operator === '&&' ? false : visibile);
        return visita(n.right, n, visibile);
      case 'BinaryExpression':
        return void [n.left, n.right].forEach(x => visita(x, n, n.operator === '+' && visibile));
      case 'ArrowFunctionExpression':
      case 'FunctionExpression':
        return void [n.params, n.body].forEach(x => visita(x, n, false));
      case 'TemplateLiteral': {
        const testo = n.quasis
          .map((q: N, i: number) => (i ? `{${i - 1}}` : '') + (q.value.cooked ?? q.value.raw))
          .join('');
        const k = norma(testo);
        if (k in DIZIONARIO && !dati.has(k)) {
          usa.add('__t');
          const [p, d] = bordi(testo);
          // In italiano vale il testo del codice, a capo compresi: un prompt schiacciato su una riga si legge male, e il modello lo segue peggio.
          const apre = `(${p ? '" "+' : ''}__t(${JSON.stringify(/\n/.test(testo) ? testo.trim() : k)}`;
          const chiude = `)${d ? '+" "' : ''})`;
          if (!n.expressions.length) cambia(inizio(n), fine(n), apre + chiude);
          else {
            cambia(inizio(n), inizio(n.expressions[0]), `${apre},(`);
            for (let i = 1; i < n.expressions.length; i++)
              cambia(fine(n.expressions[i - 1]), inizio(n.expressions[i]), '),(');
            cambia(fine(n.expressions.at(-1)), fine(n), `)${chiude}`);
          }
        } else if (/[a-zà-ù]{2}/i.test(k.replace(/\{\d+\}/g, ''))) manca?.(k, n.loc?.start.line);
        return visita(n.expressions, n, k in DIZIONARIO || visibile);
      }
      case 'TaggedTemplateExpression':
        return;
      case 'SwitchCase':
        return visita(n.consequent, n, visibile);
      case 'ObjectProperty':
      case 'Property':
        if (n.computed) visita(n.key, n, visibile);
        return visita(n.value, n, false);
      case 'MemberExpression':
      case 'OptionalMemberExpression':
        visita(n.object, n, visibile);
        if (n.computed && n.property.type !== 'StringLiteral') visita(n.property, n, visibile);
        return;
      case 'CallExpression': {
        const f = n.callee;
        // I nomi dello scaffale servono a riconoscere i cibi: restano in italiano, si traducono i consigli su come usarli.
        if (file === 'nucleo/scaffale.ts' && f.name === 'P') return visita(n.arguments.slice(2), n, visibile);
        const a = n.arguments;
        if (f.property?.name === 'replace' && a[0]?.value === '.' && a[1]?.value === ',') {
          usa.add('DEC');
          cambia(inizio(a[1]), fine(a[1]), 'DEC');
          return visita(f.object, n, visibile);
        }
        visita(f, n, false);
        return visita(a, n, false);
      }
    }
    for (const k in n)
      if (
        ![
          'loc',
          'start',
          'end',
          'range',
          'extra',
          'comments',
          'tokens',
          'errors',
          'typeAnnotation',
          'typeParameters',
          'returnType',
        ].includes(k) &&
        !/omments$/.test(k)
      )
        visita(n[k], n, visibile);
  };
  visita(ast.program ?? ast, null, false);
  if (!mod.length) return null;
  mod.sort((x, y) => x.da - y.da);
  let out = '',
    i = 0;
  for (const m of mod) {
    out += src.slice(i, m.da) + m.t;
    i = m.a;
  }
  return { code: out + src.slice(i), usa: [...usa] };
}
export const lingue = (): Plugin => ({
  name: 'lingue',
  enforce: 'pre',
  async transform(src, id) {
    const file = relative(QUI, id.split('?')[0]).replaceAll('\\', '/');
    if (!/^(web\/src|nucleo)\/.*\.tsx?$/.test(file) || file === 'nucleo/lingua.ts' || file === 'web/src/avvio.ts')
      return null;
    const x = await traduci(src, file);
    if (!x) return null;
    // I nomi generati non devono scontrarsi con quelli già importati nel file.
    const gia = new Set(
      x.usa.filter(u => new RegExp(`import \\{[^}]*\\b${u}\\b[^}]*\\} from '[^']*lingua\\.ts'`).test(src)),
    );
    const nuovi = x.usa.filter(u => !gia.has(u));
    return {
      code: `${nuovi.length ? `import { ${nuovi.join(', ')} } from ${JSON.stringify(join(QUI, 'nucleo/lingua.ts'))};\n` : ''}${x.code}`,
      map: null,
    };
  },
  /** Un pezzo per lingua: si scarica solo quella che serve. */
  resolveId: id => (id.startsWith('virtual:lingua/') ? `\0${id}` : null),
  load(id) {
    if (!id.startsWith('\0virtual:lingua/')) return null;
    const l = id.slice('\0virtual:lingua/'.length);
    const di = (v: Voci) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x[l] ?? k]));
    return `export default ${JSON.stringify({ lingua: l, testi: di(DIZIONARIO), nomi: di(NOMI) })}`;
  },
});
export async function mancanti() {
  const m = new Map<string, string>();
  for (const d of ['web/src', 'nucleo'])
    for (const f of readdirSync(join(QUI, d))) {
      const file = `${d}/${f}`;
      if (!/\.tsx?$/.test(f) || file === 'nucleo/lingua.ts' || file === 'web/src/avvio.ts') continue;
      await traduci(readFileSync(join(QUI, file), 'utf8'), file, (k, r) => m.has(k) || m.set(k, `${file}:${r}`));
    }
  return m;
}

/** Quello che il controllo può ignorare: indirizzi, formati, nomi di campi. Una frase vera ha uno spazio fra due parole, o una maiuscola. */
const frase = (k: string) => {
  if (/^(Enter|Escape|LANGUAGE|IDIOMA|SPRACHE|LANGUE)\b/.test(k)) return false;
  const x = k.replace(/\{\d+\}/g, ' ').trim();
  if (
    /^(BEGIN|END|VERSION|PRODID|UID|DT|RRULE|TRANSP|SUMMARY|DESCRIPTION|ACTION|TRIGGER|DURATION)|^[({]|^H |https?:|^data:|^"/.test(
      x,
    )
  )
    return false;
  if (/^(di del della|Ciba\/2)/.test(x)) return false;
  return /[a-zà-ù]{2,}[,.]? +[a-zà-ù’]{2,}/i.test(x) || /^[A-ZÀ-Ú][a-zà-ù]{3,}$/.test(x);
};
if (process.argv[1] === import.meta.filename) {
  const l = [...(await mancanti())].filter(([k]) => frase(k));
  for (const [k, f] of l) console.log(`${f}\t${k.slice(0, 140)}`);
  console.log(l.length ? `${l.length} testi senza traduzione` : 'Tutti i testi hanno una traduzione');
  process.exitCode = l.length ? 1 : 0;
}
