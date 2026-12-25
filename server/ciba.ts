#!/usr/bin/env node
// `ciba`: il diario alimentare da riga di comando, per chi lo usa e per gli agenti.
const BASE = process.env.CIBA_URL ?? 'http://127.0.0.1:8096';
const [cmd, ...resto] = process.argv.slice(2);
const AIUTO = `ciba — il diario alimentare (stessi dati dell'app)

  ciba oggi | giorno AAAA-MM-GG     pasti, totali e movimento di un giorno (JSON)
  ciba periodo [N]                  ultimi N giorni registrati, totali e band (default 14)
  ciba alimenti                     alimenti conosciuti, porzione solita, valori per 100 g
  ciba spesa                        che cosa manca, che cosa conviene comprare, che cosa c'è forse in casa
  ciba settimana [AAAA-MM-GG]       il riepilogo della settimana di quel giorno (default questa)
  ciba scrivi "testo"               come la casella dell'app: capisce, stima, registra, corregge, risponde
  ciba bevi 500 [nome] [mg caffeina] segna acqua o un'altra bevanda, senza modello
  ciba json [file]                  importa un JSON di pasti (da file o da stdin)
  ciba corpo file.csv               passi, sonno, battito e peso da un'esportazione qualsiasi (o JSON con «days»)
  ciba link                         il link per collegare a questo nodo un telefono o un altro computer
  ciba schema                       i campi da rispettare, come JSON Schema
  ciba analisi [N]                  dati degli ultimi N giorni con le regole per leggerli (default 30)
  ciba prompt                       il prompt da incollare in una chat qualsiasi per avere quel JSON

Un giorno senza pasti è un giorno senza dati, non un digiuno. «scrivi» usa il modello impostato sul computer: scrive davvero nel diario.`;
async function chiama(p: string, corpo?: unknown) {
  let r: Response;
  try {
    r = await fetch(
      `${BASE}/api/agente/${p}`,
      corpo === undefined
        ? {}
        : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) },
    );
  } catch {
    console.error('Ciba non risponde: systemctl --user status ciba-app');
    process.exit(1);
  }
  const x = (await r.json()) as { errore?: string; prompt?: string };
  if (!r.ok) {
    console.error(x.errore);
    process.exit(1);
  }
  return x;
}
const stampa = (x: unknown) => console.log(JSON.stringify(x, null, 1));
if (cmd === 'oggi') stampa(await chiama('giorno'));
else if (cmd === 'giorno' && /^\d{4}-\d{2}-\d{2}$/.test(resto[0] ?? ''))
  stampa(await chiama(`giorno?giorno=${resto[0]}`));
else if (cmd === 'periodo') stampa(await chiama(`periodo?ultimi=${Number(resto[0]) || 14}`));
else if (cmd === 'spesa') stampa(await chiama('spesa'));
else if (cmd === 'settimana')
  stampa(await chiama(`settimana${/^\d{4}-\d{2}-\d{2}$/.test(resto[0] ?? '') ? `?giorno=${resto[0]}` : ''}`));
else if (cmd === 'alimenti') stampa(await chiama('alimenti'));
else if (cmd === 'scrivi' && resto.length) stampa(await chiama('messaggio', { testo: resto.join(' ') }));
else if (cmd === 'bevi' && Number(resto[0]) > 0)
  stampa(await chiama('bere', { ml: Number(resto[0]), nome: resto[1], caffeina_mg: Number(resto[2]) || undefined }));
else if (cmd === 'json') {
  const { readFileSync } = await import('node:fs');
  stampa(await chiama('json', { json: readFileSync(resto[0] ?? 0, 'utf8') }));
} else if (cmd === 'corpo' && resto[0]) {
  const { readFileSync } = await import('node:fs');
  const t = readFileSync(resto[0], 'utf8');
  stampa(await chiama('corpo', /^\s*\{/.test(t) ? JSON.parse(t) : { testo: t }));
} else if (cmd === 'link') {
  const q = (await (await fetch(`${BASE}/api/collega`)).json()) as {
    indirizzi: string[];
    chiave: string;
    nome: string;
  };
  if (!q.indirizzi.length) {
    console.error(
      'Questo computer non è raggiungibile da fuori: accendi Tailscale o la rete di casa nelle Impostazioni.',
    );
    process.exit(1);
  }
  console.log(
    `${q.indirizzi[0]}/collega#u=${encodeURIComponent(q.indirizzi.join(','))}&k=${q.chiave}&n=${encodeURIComponent(q.nome)}`,
  );
} else if (cmd === 'schema') console.log(JSON.stringify(await chiama('schema'), null, 2));
else if (cmd === 'analisi')
  console.log(((await chiama(`analisi?ultimi=${Number(resto[0]) || 30}`)) as { testo: string }).testo);
else if (cmd === 'prompt') console.log((await chiama('prompt')).prompt);
else {
  console.log(AIUTO);
  if (cmd && !/^(-h|--help|aiuto)$/.test(cmd)) process.exit(2);
}
export {};
