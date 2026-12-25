// Luna attraverso Codex: si usa il programma ufficiale `codex exec`, con l'accesso ChatGPT già fatto sul PC.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { ErroreMotore, type Richiesta } from '../nucleo/motori.ts';

export interface ConfigCodex {
  modello: string;
  sforzo: string;
  comando?: string;
}

// Codex qui è solo un cervello: niente terminale, niente plugin, niente ricerche. Più veloce e non può toccare niente.
const SPENTE = [
  'shell_tool',
  'unified_exec',
  'apps',
  'plugins',
  'browser_use',
  'computer_use',
  'image_generation',
  'multi_agent',
  'hooks',
  'tool_suggest',
  'goals',
];

export async function chiediCodex(c: ConfigCodex, r: Richiesta, scadenza = 180_000): Promise<string> {
  try {
    return await esegui(c, r, true, scadenza);
  } catch (e) {
    // Finita la quota dell'accesso diretto si prova con la configurazione di Codex del PC (per esempio un bilanciatore).
    if (!(e instanceof ErroreMotore) || e.causa !== 'quota') throw e;
    try {
      return await esegui(c, r, false, scadenza);
    } catch {
      throw e;
    }
  }
}

function esegui(c: ConfigCodex, r: Richiesta, diretto: boolean, scadenza: number): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'ciba-'));
  const uscita = join(dir, 'risposta.txt');
  const argomenti = [
    'exec',
    ...(diretto ? ['--ignore-user-config'] : []),
    '--ignore-rules',
    '--ephemeral',
    '--skip-git-repo-check',
    '-s',
    'read-only',
    '-C',
    dir,
    '-m',
    c.modello,
    '-c',
    `model_reasoning_effort="${c.sforzo}"`,
    '-c',
    'approval_policy="never"',
    '-c',
    'web_search="disabled"',
    ...SPENTE.flatMap(f => ['-c', `features.${f}=false`]),
    '-o',
    uscita,
  ];
  r.immagini.forEach((im, i) => {
    const f = join(dir, `foto-${i}.${im.mime.includes('png') ? 'png' : 'jpg'}`);
    writeFileSync(f, Buffer.from(im.b64, 'base64'));
    argomenti.push('-i', f);
  });
  argomenti.push('-');
  return new Promise<string>((si, no) => {
    const p = spawn(c.comando ?? 'codex', argomenti, {
      cwd: dir,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, PATH: `${homedir()}/.local/bin:${process.env.PATH ?? ''}` },
    });
    let testo = '';
    const prendi = (b: Buffer) => {
      testo = (testo + b.toString()).slice(-6000);
    };
    p.stdout.on('data', prendi);
    p.stderr.on('data', prendi);
    const timer = setTimeout(() => {
      p.kill('SIGKILL');
      no(new ErroreMotore('rete', 'Luna ci sta mettendo troppo.', Date.now() + 30_000));
    }, scadenza);
    p.on('error', e => {
      clearTimeout(timer);
      no(
        new ErroreMotore(
          'assente',
          (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'Codex non è installato su questo computer.' : e.message,
        ),
      );
    });
    p.on('close', codice => {
      clearTimeout(timer);
      let out = '';
      try {
        out = readFileSync(uscita, 'utf8').trim();
      } catch {
        /* nessuna risposta scritta */
      }
      if (codice === 0 && out) si(out);
      else no(erroreCodex(testo));
    });
    p.stdin.on('error', () => {});
    p.stdin.end(`${r.sistema}\n\n=====\n\n${r.testo}`);
  }).finally(() => rmSync(dir, { recursive: true, force: true }));
}

export function erroreCodex(t: string): ErroreMotore {
  if (/usage limit|limit reached|rate limit|quota/i.test(t)) {
    const ore = /(?:in|again in)\s+(?:(\d+)\s*d(?:ays?)?)?\s*(?:(\d+)\s*h(?:ours?|r)?)?\s*(?:(\d+)\s*m)?/i.exec(
      t.slice(t.search(/limit/i)),
    );
    const ms = ore ? (+(ore[1] ?? 0) * 24 * 60 + +(ore[2] ?? 0) * 60 + +(ore[3] ?? 0)) * 60_000 : 0;
    return new ErroreMotore(
      'quota',
      'Luna ha finito la quota di Codex.',
      Date.now() + Math.min(ms || 30 * 60_000, 30 * 60_000),
    );
  }
  if (/not logged in|login|401|unauthorized/i.test(t))
    return new ErroreMotore('chiave', 'Codex sul computer ha perso l’accesso: serve «codex login».');
  if (/model.*(not found|not supported|does not exist)|unknown model/i.test(t))
    return new ErroreMotore('modello', 'Codex non conosce questo modello.');
  if (/stream|connect|network|timed? ?out|dns/i.test(t))
    return new ErroreMotore('rete', 'Codex non riesce a collegarsi.', Date.now() + 60_000);
  return new ErroreMotore(
    'altro',
    `Codex si è fermato: ${t.trim().split('\n').at(-1)?.slice(0, 160) ?? 'nessun dettaglio'}`,
  );
}
