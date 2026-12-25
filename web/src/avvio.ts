// La prima cosa che gira: sceglie la lingua e poi apre l'app. Deve venire prima di tutto, perché molti testi si leggono una volta sola.
// Solo il tipo: caricare qui il modulo delle lingue vorrebbe dire leggerlo prima di aver scelto.
import type { Lingua } from '../../nucleo/lingua.ts';

const PEZZI: Record<Exclude<Lingua, 'it'>, () => Promise<{ default: unknown }>> = {
  en: () => import('virtual:lingua/en'),
  es: () => import('virtual:lingua/es'),
  de: () => import('virtual:lingua/de'),
  fr: () => import('virtual:lingua/fr'),
};
const LINGUE: Lingua[] = ['it', 'en', 'es', 'de', 'fr'];
const scelta = (): Lingua => {
  let detta: string | null = null;
  try {
    detta = localStorage.getItem('ciba-lingua');
  } catch {
    /* senza archivio vale quella del dispositivo */
  }
  const c = (x?: string | null) => LINGUE.find(l => l === x?.slice(0, 2).toLowerCase());
  // Una lingua che Ciba non parla: meglio l'inglese dell'italiano.
  return c(detta) ?? navigator.languages.map(c).find(x => x) ?? 'en';
};
const l = scelta();
document.documentElement.lang = l;
if (l !== 'it')
  try {
    (globalThis as { __ciba?: unknown }).__ciba = (await PEZZI[l]()).default;
  } catch {
    /* il pezzo non si carica: resta l'italiano, ma l'app si apre */
  }
await import('./main.tsx');
export {};
