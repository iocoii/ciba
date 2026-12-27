// Le lingue. Il codice è scritto in italiano: alla compilazione strumenti/lingue.ts mette __t() attorno ai testi che stanno nel dizionario.
// Qui non c'è niente da caricare: la pagina mette la lingua scelta in globalThis.__ciba prima di aprire il resto. Sul server e nelle prove resta l'italiano.
export type Lingua = 'it' | 'en' | 'es' | 'de' | 'fr';
export const LINGUE: { k: Lingua; nome: string }[] = [
  { k: 'it', nome: 'Italiano' },
  { k: 'en', nome: 'English' },
  { k: 'es', nome: 'Español' },
  { k: 'de', nome: 'Deutsch' },
  { k: 'fr', nome: 'Français' },
];
interface Casa {
  lingua: Lingua;
  testi: Record<string, string>;
  /** parole che nei dati restano in italiano e si traducono solo per mostrarle */ nomi: Record<string, string>;
}
const casa = (globalThis as { __ciba?: Casa }).__ciba;
export const LINGUA: Lingua = casa?.lingua ?? 'it';
export const LOCALE = { it: 'it-IT', en: 'en-GB', es: 'es-ES', de: 'de-DE', fr: 'fr-FR' }[LINGUA];
/** Il segno dei decimali nei numeri scritti a mano. */
export const DEC = LINGUA === 'en' ? '.' : ',';

/** Lo chiama solo il codice generato: la chiave è il testo italiano, coi buchi numerati. */
export function __t(k: string, ...x: unknown[]): string {
  const s = casa ? (casa.testi[k] ?? casa.testi[k.replace(/\s+/g, ' ')] ?? k) : k;
  return x.length ? s.replace(/\{(\d+)\}/g, (m, i: string) => (Number(i) < x.length ? String(x[Number(i)]) : m)) : s;
}
/** Il nome da mostrare per una cosa che nei dati è scritta in italiano: «cena», «Acqua», un prodotto dello scaffale. */
export const tn = (s: string): string => casa?.nomi[s] ?? s;
/** In tedesco i nomi tengono la maiuscola. */
export const minuscolo = (s: string) => (LINGUA === 'de' ? s : s.charAt(0).toLowerCase() + s.slice(1));

// ---- riconoscere i cibi ----
// Gruppi, allergie, dispensa e consigli riconoscono i nomi italiani. Chi scrive in un'altra lingua porta con sé il nome italiano generico, chiesto al modello.
const chiave = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const noti = new Map<string, string>();
export function impara(nome: string, it: string) {
  if (nome && it) noti.set(chiave(nome), it);
}
for (const [it, qui] of Object.entries(casa?.nomi ?? {})) impara(qui, it);
export function inItaliano(nome: string): string {
  if (!noti.size) return nome;
  const k = chiave(nome);
  return noti.get(k) ?? noti.get(k.split(',')[0]) ?? nome;
}
