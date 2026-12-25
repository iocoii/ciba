// I cervelli possibili. Tutti ricevono la stessa richiesta e restituiscono testo; il JSON lo legge json.ts.
export interface Immagine {
  mime: string;
  b64: string;
}
export interface Richiesta {
  sistema: string;
  testo: string;
  immagini: Immagine[];
}
export type Causa = 'rete' | 'chiave' | 'quota' | 'immagini' | 'modello' | 'formato' | 'assente' | 'altro';
export class ErroreMotore extends Error {
  causa: Causa;
  riprova?: number;
  constructor(causa: Causa, messaggio: string, riprova?: number) {
    super(messaggio);
    this.causa = causa;
    this.riprova = riprova;
  }
}

export interface ConfigApi {
  fornitore: string;
  base: string;
  modello: string;
}
/** Fornitori già pronti: si sceglie il nome e si incolla la chiave. L'ultimo è libero. */
export const FORNITORI: { id: string; nome: string; base: string; modello: string; dove?: string }[] = [
  {
    id: 'openai',
    nome: 'OpenAI',
    base: 'https://api.openai.com/v1',
    modello: 'gpt-6-luna',
    dove: 'platform.openai.com/api-keys',
  },
  {
    id: 'gemini',
    nome: 'Google Gemini',
    base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    modello: '',
    dove: 'aistudio.google.com/apikey',
  },
  {
    id: 'anthropic',
    nome: 'Anthropic',
    base: 'https://api.anthropic.com/v1',
    modello: 'claude-haiku-5-5',
    dove: 'console.anthropic.com',
  },
  {
    id: 'openrouter',
    nome: 'OpenRouter',
    base: 'https://openrouter.ai/api/v1',
    modello: '',
    dove: 'openrouter.ai/keys',
  },
  { id: 'deepseek', nome: 'DeepSeek', base: 'https://api.deepseek.com/v1', modello: '', dove: 'platform.deepseek.com' },
  { id: 'mistral', nome: 'Mistral', base: 'https://api.mistral.ai/v1', modello: '', dove: 'console.mistral.ai' },
  { id: 'altro', nome: 'Un altro', base: '', modello: '' },
];

/** Come si fa una richiesta HTTP: sul server è fetch, sul telefono passa dal guscio Android che aggiunge la chiave. */
export type Http = (r: {
  url: string;
  metodo: 'GET' | 'POST';
  intestazioni: Record<string, string>;
  corpo?: string;
}) => Promise<{ stato: number; testo: string }>;
/** Al posto della chiave: il guscio la mette solo se l'indirizzo è quello con cui è stata salvata. */
export const segnaposto = (id: string) => `{{CHIAVE:${id}}}`;

function intestazioni(c: ConfigApi, chiave: string): Record<string, string> {
  return c.fornitore === 'anthropic'
    ? { 'content-type': 'application/json', 'x-api-key': chiave, 'anthropic-version': '2023-06-01' }
    : { 'content-type': 'application/json', authorization: `Bearer ${chiave}` };
}
const radice = (c: ConfigApi) =>
  c.base
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/(chat\/completions|messages)$/, '');

export function erroreHttp(stato: number, testo: string): ErroreMotore {
  let msg = '';
  try {
    const e = JSON.parse(testo);
    const o = Array.isArray(e) ? e[0] : e;
    msg = o?.error?.message ?? o?.message ?? (typeof o?.error === 'string' ? o.error : '');
  } catch {
    msg = testo.slice(0, 200);
  }
  const m = msg.toLowerCase();
  if (stato === 401 || stato === 403)
    return new ErroreMotore(
      'chiave',
      /expired|scadut/.test(m) ? 'La chiave API è scaduta.' : 'La chiave API non viene accettata.',
    );
  if (stato === 402 || /insufficient|quota|credit|billing/.test(m))
    return new ErroreMotore('quota', 'Credito o quota finiti su questo provider.');
  if (stato === 429) return new ErroreMotore('quota', 'Il provider chiede di rallentare.', Date.now() + 60_000);
  if (/image|vision|multimodal/.test(m))
    return new ErroreMotore('immagini', 'Questo modello non vede le foto: scegline uno che le legge.');
  if (stato === 404 || /model/.test(m))
    return new ErroreMotore('modello', `Modello non trovato: ${msg.slice(0, 140) || 'controlla il nome'}`);
  if (stato >= 500) return new ErroreMotore('rete', 'Il provider ha un problema.', Date.now() + 60_000);
  return new ErroreMotore('altro', msg.slice(0, 200) || `Errore ${stato}`);
}

// Mezza risposta sembra un pasto intero a cui manca qualcosa: meglio dirlo che salvarla.
const tagliata = () => new ErroreMotore('formato', 'La risposta del modello si è interrotta a metà: riprova.');
export async function chiediApi(c: ConfigApi, chiave: string, r: Richiesta, http: Http): Promise<string> {
  if (!c.base || !c.modello) throw new ErroreMotore('assente', 'Manca il provider o il modello.');
  const h = intestazioni(c, chiave);
  if (c.fornitore === 'anthropic') {
    const contenuto = [
      ...r.immagini.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.mime, data: i.b64 } })),
      { type: 'text', text: r.testo },
    ];
    const x = await http({
      url: `${radice(c)}/messages`,
      metodo: 'POST',
      intestazioni: h,
      corpo: JSON.stringify({
        model: c.modello,
        max_tokens: 8000,
        system: r.sistema,
        messages: [{ role: 'user', content: contenuto }],
      }),
    });
    if (x.stato !== 200) throw erroreHttp(x.stato, x.testo);
    const o = JSON.parse(x.testo);
    if (o.stop_reason === 'max_tokens') throw tagliata();
    const t = (o.content ?? [])
      .filter((b: { type: string }) => b.type === 'text')
      .map((b: { text: string }) => b.text)
      .join('');
    if (!t) throw new ErroreMotore('formato', 'Il modello ha risposto vuoto.');
    return t;
  }
  const utente = r.immagini.length
    ? [
        { type: 'text', text: r.testo },
        ...r.immagini.map(i => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.b64}` } })),
      ]
    : r.testo;
  const corpo = {
    model: c.modello,
    messages: [
      { role: 'system', content: r.sistema },
      { role: 'user', content: utente },
    ],
  };
  const manda = (extra: object) =>
    http({
      url: `${radice(c)}/chat/completions`,
      metodo: 'POST',
      intestazioni: h,
      corpo: JSON.stringify({ ...corpo, ...extra }),
    });
  let x = await manda({ response_format: { type: 'json_object' } });
  // Non tutti accettano response_format: il lettore JSON se la cava anche senza.
  if (x.stato === 400 && /response_format|json/i.test(x.testo)) x = await manda({});
  if (x.stato !== 200) throw erroreHttp(x.stato, x.testo);
  const s = JSON.parse(x.testo).choices?.[0];
  if (s?.finish_reason === 'length') throw tagliata();
  const m = s?.message?.content;
  const t = Array.isArray(m) ? m.map((p: { text?: string }) => p.text ?? '').join('') : m;
  if (!t) throw new ErroreMotore('formato', 'Il modello ha risposto vuoto.');
  return t;
}

export async function modelliApi(c: ConfigApi, chiave: string, http: Http): Promise<string[]> {
  const x = await http({ url: `${radice(c)}/models`, metodo: 'GET', intestazioni: intestazioni(c, chiave) });
  if (x.stato !== 200) throw erroreHttp(x.stato, x.testo);
  const d = JSON.parse(x.testo);
  return ((d.data ?? d.models ?? []) as { id?: string; name?: string }[])
    .map(m => (m.id ?? m.name ?? '').replace(/^models\//, ''))
    .filter(Boolean)
    .sort();
}

/** Chi incolla la sua prima chiave non deve conoscere i nomi: si propone il più recente fra i piccoli e veloci. Vuoto se non se ne riconosce uno. */
export function modelloBuono(l: string[]): string {
  const no =
    /embed|tts|audio|image|live|preview|exp\b|experimental|vision-only|search|realtime|transcri|moderation|instruct|codex|nano|\d{4}-?\d{2}-?\d{2}$/i;
  const si = [/flash(?!.*lite)/i, /haiku/i, /luna/i, /\bmini\b|-mini/i, /small/i, /flash-lite/i];
  // 2.10 viene dopo 2.9: sono due numeri, non un decimale.
  const versione = (m: string) => {
    const [a = 0, b = 0] = (/(\d+(?:[.-]\d{1,2})?)/.exec(m)?.[1] ?? '').split(/[.-]/).map(Number);
    return a * 1000 + b;
  };
  for (const r of si) {
    const x = l
      .filter(m => r.test(m) && !no.test(m))
      .sort((a, b) => versione(b) - versione(a) || a.length - b.length)[0];
    if (x) return x;
  }
  return '';
}
