import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leggi, sembraJson, trovaJson } from '../nucleo/json.ts';
import { annulla, applica } from '../nucleo/applica.ts';
import type { Cervello } from '../nucleo/cervelli.ts';
import { Archivio, nonTorna, somma, spostaGiorno, unisciCopie } from '../nucleo/calcoli.ts';
import { bandDi, pocoPortata, quantoFa, righeBand, statoBand } from '../nucleo/band.ts';
import { datiPerAnalisi } from '../nucleo/formato.ts';
import type { Riga } from '../nucleo/tipi.ts';
import {
  conEstremo,
  conGrammi,
  fasciaDi,
  fasciaGiorno,
  fasciaPasto,
  margineDopo,
  pastoConEstremo,
} from '../nucleo/margine.ts';
import { daDire, paeseDi, riguardo } from '../nucleo/riguardo.ts';
import { regolaBere, totaleBere } from '../nucleo/bere.ts';
const ora = new Date(2026, 11, 23, 21, 0);
const primo = (t: string) => {
  const z = leggi(trovaJson(t), ora).azioni[0];
  assert.equal(z.tipo, 'pasto');
  return (z as Extract<typeof z, { tipo: 'pasto' }>).pasto;
};

test('JSON di una chat: testo attorno, virgole finali, commenti, risposta tagliata', () => {
  const p = primo(
    'Ecco il tuo pasto!\n```json\n{"ciba":2,"pasti":[{"titolo":"Pasta","ora":"13:15",/* ciao */"alimenti":[{"nome":"pasta, cotta","grammi":"200 g","per_100g":{"energia_kcal":158,"proteine_g":5.8,"carboidrati_g":31,"grassi_g":0.9,},},],}]}\n```\nBuon appetito',
  );
  assert.equal(p.voci[0].grammi, 200);
  assert.equal(p.voci[0].per100.energia_kcal, 158);
  assert.equal(p.momento, 'pranzo');
  assert.equal(
    primo('{"pasti":[{"titolo":"Mela","alimenti":[{"nome":"mela","grammi":150,"per_100g":{"energia_kcal":52').voci[0]
      .nome,
    'mela',
  );
  assert.throws(() => trovaJson('niente qui'));
  assert.ok(sembraJson('{"alimenti":[]}'));
  assert.ok(!sembraJson('ho mangiato {boh}'));
});
test('JSON in inglese e formato vecchio: i valori per porzione diventano per 100 g', () => {
  const p = primo(
    '{"meals":[{"name":"Rice","meal_type":"lunch","foods":[{"name":"rice","quantity":"200g","calories":260,"protein":5.4,"salt":0.5}]}]}',
  );
  assert.equal(p.voci[0].per100.energia_kcal, 130);
  assert.ok(Math.abs(p.voci[0].per100.sodio_mg! - 100) < 0.1);
  assert.equal(p.momento, 'pranzo');
  const v = primo(
    '{"versione":1,"data":"2026-12-21","slot":"PRANZO","descrizione":"riso","alimenti":[{"nome":"riso","grammi":50,"energia_kcal":65,"ferro_mg":null}]}',
  );
  assert.equal(v.giorno, '2026-12-21');
  assert.equal(v.voci[0].per100.energia_kcal, 130);
  assert.equal(v.voci[0].per100.ferro_mg, undefined);
});
test('popola gli alimenti, riusa quelli noti, corregge e torna indietro', () => {
  const a = new Archivio();
  const metti = (rs: Riga[]) => rs.forEach(r => a.accogli(r));
  const e = applica(
    a,
    leggi(
      {
        pasti: [
          {
            titolo: 'Yogurt',
            alimenti: [{ nome: 'Yogurt greco 0%', grammi: 170, per_100g: { energia_kcal: 57, proteine_g: 10.3 } }],
          },
        ],
      },
      ora,
    ),
    { fonte: { tipo: 'api' } },
  );
  metti(e.righe);
  const id = e.pasti[0];
  assert.equal(a.tutte('alimento').length, 1);
  const c = applica(
    a,
    leggi(
      {
        azioni: [
          { tipo: 'correggi', id, alimenti: [{ id: 'yogurt-greco-0', nome: 'yogurt', grammi: 85, come: 'detta' }] },
          { tipo: 'peso', kg: '58,4' },
          { tipo: 'ricorda', testo: 'Caffè amaro' },
        ],
      },
      ora,
    ),
    { fonte: { tipo: 'api' } },
  );
  metti(c.righe);
  assert.equal(Math.round(somma(a.prendi('pasto', id)!.d.voci).valori.energia_kcal!), 48);
  assert.equal(a.tutte('peso')[0].d.kg, 58.4);
  metti(annulla(c));
  assert.equal(a.prendi('pasto', id)!.d.voci[0].grammi, 170);
  assert.equal(a.tutte('peso').length, 0);
  assert.equal(a.tutte('ricordo').length, 0);
  assert.ok(nonTorna({ energia_kcal: 50, proteine_g: 20, carboidrati_g: 50, grassi_g: 10 }));
});

test(
  'due nodi indipendenti: fornitore API, sincronizzazione, foto e porta chiusa a chi non ha la chiave',
  { timeout: 20_000 },
  async t => {
    const visti: { auth?: string; corpo: { messages: { content: unknown }[]; response_format?: unknown } }[] = [];
    const finto = createServer(async (q, r) => {
      let b = '';
      for await (const x of q) b += x;
      const corpo = JSON.parse(b);
      visti.push({ auth: q.headers.authorization, corpo });
      if (corpo.response_format) {
        r.writeHead(400);
        return r.end('{"error":{"message":"response_format non supportato"}}');
      }
      r.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  'Fatto: {"azioni":[{"tipo":"pasto","titolo":"Toast","alimenti":[{"nome":"toast","grammi":120,"per_100g":{"energia_kcal":250}}]}]}',
              },
            },
          ],
        }),
      );
    }).listen(0, '127.0.0.1');
    await new Promise(s => finto.once('listening', s));
    const porta = (finto.address() as { port: number }).port;
    const base = mkdtempSync(join(tmpdir(), 'ciba-prova-'));
    const nodi = [
      ['a', 18601],
      ['b', 18602],
    ].map(([n, p]) => {
      const d = join(base, String(n));
      mkdirSync(d);
      writeFileSync(
        join(d, 'c.json'),
        JSON.stringify({
          chiave: `chiave-${n}-abcdefghijkl`,
          api: { fornitore: 'altro', base: `http://127.0.0.1:${porta}/v1`, modello: 'finto', chiave: 'segreta' },
        }),
      );
      return {
        u: `http://127.0.0.1:${p}`,
        k: `chiave-${n}-abcdefghijkl`,
        proc: spawn(process.execPath, ['server/server.ts'], {
          env: {
            ...process.env,
            CIBA_DATI: d,
            CIBA_CONFIG: join(d, 'c.json'),
            CIBA_PORTA: String(p),
            CIBA_SOLO_LOCALE: '1',
            CIBA_BAND: '',
          },
          stdio: 'ignore',
        }),
      };
    });
    t.after(() => {
      nodi.forEach(n => n.proc.kill());
      finto.close();
    });
    const [A, B] = nodi;
    for (const n of nodi)
      for (let i = 0; i < 60; i++) {
        try {
          await fetch(`${n.u}/api/stato`);
          break;
        } catch {
          await new Promise(s => setTimeout(s, 80));
        }
      }
    const manda = (u: string, c: unknown, h = {}) =>
      fetch(u, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(c) });
    assert.equal((await manda(`${A.u}/api/agente/messaggio`, { testo: 'un toast' })).status, 200);
    assert.equal(visti.at(-1)!.auth, 'Bearer segreta');
    assert.equal(visti.length, 2);
    const { http } = await import('node:http').then(m => ({ http: m }));
    const daFuori = (chiave?: string) =>
      new Promise<number>(s =>
        http.get(
          `${A.u}/api/agente/giorno`,
          { headers: { host: 'altrove:1', ...(chiave ? { 'x-ciba-chiave': chiave } : {}) } },
          r => {
            r.resume();
            s(r.statusCode!);
          },
        ),
      );
    assert.equal(await daFuori(), 401);
    assert.equal(await daFuori(A.k), 200);
    assert.equal((await manda(`${A.u}/api/config`, {}, { origin: 'http://cattivo.it' })).status, 403);
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    await fetch(`${A.u}/api/foto/foto-di-prova`, { method: 'PUT', body: jpg });
    await manda(`${A.u}/api/sync`, {
      righe: [{ t: 'foto', id: 'foto-di-prova', agg: 5, d: { mime: 'image/jpeg', larghezza: 1, altezza: 1 } }],
    });
    const l = await manda(`${B.u}/api/nodi`, { link: `x/collega#u=${encodeURIComponent(A.u)}&k=${A.k}&n=A` });
    assert.equal((await l.json()).nodi[0].vivo, true);
    const pasti = async (u: string) =>
      ((await (await fetch(`${u}/api/agente/giorno`)).json()) as { pasti: { titolo: string }[] }).pasti
        .map(p => p.titolo)
        .sort();
    assert.deepEqual(await pasti(B.u), ['Toast']);
    assert.equal((await fetch(`${B.u}/api/foto/foto-di-prova`)).status, 200);
    await manda(`${B.u}/api/agente/json`, {
      json: '{"pasti":[{"titolo":"Mela","alimenti":[{"nome":"mela","grammi":150,"energia_kcal":78}]}]}',
    });
    for (let i = 0; i < 30 && (await pasti(A.u)).length < 2; i++) await new Promise(s => setTimeout(s, 100));
    assert.deepEqual(await pasti(A.u), ['Mela', 'Toast']);
  },
);

test('formato da copiare: esempio e schema dicono la stessa cosa, e un alimento noto può arrivare senza valori', async () => {
  const { esempioFormato, schemaFormato, datiPerAnalisi } = await import('../nucleo/formato.ts');
  const { senzaValori } = await import('../nucleo/applica.ts');
  const { promptEsterno } = await import('../nucleo/prompt.ts');
  const es = JSON.parse(esempioFormato());
  const al = schemaFormato().properties.pasti.items.properties.alimenti.items.properties;
  assert.deepEqual(Object.keys(es.pasti[0].alimenti[0].per_100g), Object.keys(al.per_100g.properties));
  for (const k of Object.keys(es.pasti[0].alimenti[0])) assert.ok(k in al, k);
  const a = new Archivio();
  applica(a, leggi(es, ora), { fonte: { tipo: 'json' } }).righe.forEach(r => a.accogli(r));
  assert.match(promptEsterno(a), /pasta di semola, cotta \(di solito 230 g\)/);
  const noto = leggi(
    { pasti: [{ titolo: 'Pasta', alimenti: [{ nome: 'Pasta di semola, cotta', grammi: 200 }] }] },
    ora,
  );
  assert.equal(senzaValori(noto, a), false);
  const e = applica(a, noto, { fonte: { tipo: 'json' } });
  assert.equal(somma((e.righe.find(r => r.t === 'pasto') as Riga<'pasto'>).d.voci).valori.energia_kcal, 316);
  assert.equal(senzaValori(leggi({ pasti: [{ titolo: 'X', alimenti: [{ nome: 'mai visto' }] }] }, ora), a), true);
  const d = datiPerAnalisi(a, 7, '2026-12-23');
  assert.equal(JSON.parse(d.split('```json')[1].split('```')[0]).giorni[0].totale.energia_kcal, 363.4);
});

test('da bere: acqua e caffè senza farne un pasto, bevande nei pasti, caffeina che si dimezza', async () => {
  const { bereDel, residuo, dosi } = await import('../nucleo/calcoli.ts');
  const a = new Archivio();
  const g = '2026-12-23';
  applica(
    a,
    leggi(
      {
        azioni: [
          { tipo: 'bere', nome: 'Acqua', ml: 500, ora: '10:00' },
          { tipo: 'bere', nome: 'Espresso', ml: 30, caffeina_mg: 63, ora: '14:00' },
          {
            tipo: 'pasto',
            titolo: 'Colazione',
            ora: '08:00',
            alimenti: [
              { nome: 'cappuccino', grammi: 180, bevanda: true, per_100g: { energia_kcal: 55, caffeina_mg: 35 } },
              { nome: 'cornetto', grammi: 60, per_100g: { energia_kcal: 400 } },
            ],
          },
          {
            tipo: 'pasto',
            titolo: 'Birra',
            ora: '20:00',
            alimenti: [{ nome: 'birra', grammi: 400, bevanda: true, per_100g: { energia_kcal: 43, alcol_g: 3.9 } }],
          },
        ],
      },
      ora,
    ),
    { fonte: { tipo: 'api' } },
  ).righe.forEach(r => a.accogli(r));
  const b = bereDel(a, g);
  assert.equal(b.ml, 710);
  assert.equal(b.caffeina, 126);
  assert.equal(a.tutte('pasto').length, 2);
  assert.equal(dosi(a, g).length, 2);
  const x = residuo(100, 3),
    y = residuo(100, 8);
  assert.ok(Math.abs(y / x - 0.5) < 0.01);
  assert.equal(residuo(100, 0), 0);
  assert.equal(somma(a.tutte('pasto').flatMap(p => p.d.voci)).parziali.has('caffeina_mg'), false);
});

test('un JSON solo con tutto dentro, e dati parziali: si salva quello che c’è e si segna quello che manca', async () => {
  const { bereDel, bevandeRapide } = await import('../nucleo/calcoli.ts');
  const { senzaValori } = await import('../nucleo/applica.ts');
  const { promptEsterno } = await import('../nucleo/prompt.ts');
  const g = '2026-12-23';
  const a = new Archivio();
  const metti = (x: unknown) => {
    const l = leggi(x, ora);
    const e = applica(a, l, { fonte: { tipo: 'json' } });
    e.righe.forEach(r => a.accogli(r));
    return { l, e };
  };
  const tutto = metti({
    ciba: 2,
    pasti: [
      {
        titolo: 'Colazione',
        momento: 'colazione',
        alimenti: [
          { nome: 'cappuccino', ml: 180, per_100g: { energia_kcal: 55, caffeina_mg: 35 } },
          { nome: 'acqua', grammi: 200 },
        ],
        bere: [{ nome: 'espresso', ml: 30, caffeina_mg: 63 }],
      },
    ],
    bere: [
      { nome: 'Acqua', ml: '50 cl' },
      { nome: 'tè', ml: 200, caffeina_mg: 40, volte: 2 },
    ],
    peso_kg: 58.2,
    attivita: [{ nome: 'Trazioni', minuti: 30 }],
  });
  assert.equal(tutto.e.mancanti.length, 0);
  assert.equal(a.tutte('pasto').length, 1);
  assert.equal(a.tutte('pasto')[0].d.voci.length, 1);
  assert.equal(a.tutte('peso')[0].d.kg, 58.2);
  assert.equal(a.tutte('attivita').length, 1);
  const b = bereDel(a, g);
  assert.equal(b.ml, 180 + 200 + 30 + 500 + 400);
  assert.equal(b.caffeina, 63 + 63 + 80);
  for (const x of [
    { acqua_ml: 750 },
    { acqua: '0,5 l' },
    { bere: 500 },
    { bere: ['un caffè'] },
    { bere: { nome: 'Caffè' } },
  ])
    assert.equal(leggi(x, ora).azioni[0].tipo, 'bere', JSON.stringify(x));
  assert.deepEqual(
    leggi({ acqua: '0,5 l' }, ora).azioni.map(z => z.tipo === 'bere' && z.ml),
    [500],
  );
  // Un caffè senza numeri si salva lo stesso; la caffeina resta da stimare, non diventa zero.
  const c = metti({ bere: [{ nome: 'Ginseng' }] });
  assert.equal(c.e.mancanti[0].dice, 'quanti ml e la caffeina');
  const id = c.e.mancanti[0].id;
  assert.equal(a.prendi('sorso', id)!.d.caffeina_mg, undefined);
  metti({ azioni: [{ tipo: 'correggi_bere', id, ml: 50, caffeina_mg: 40 }] });
  assert.equal(a.prendi('sorso', id)!.d.caffeina_mg, 40);
  const d = metti({ bere: [{ nome: 'ginseng' }] });
  assert.equal(d.e.mancanti.length, 0);
  assert.ok(bevandeRapide(a).some(x => x.nome === 'Ginseng' && x.caffeina_mg === 40));
  const p = metti({ pasti: [{ titolo: 'Kebab', alimenti: [{ nome: 'kebab', grammi: 350 }] }] });
  assert.deepEqual([p.e.pasti.length, p.e.mancanti[0].t], [1, 'pasto']);
  const q = metti({ pasti: [{ titolo: 'Panino', alimenti: [{ nome: 'panino del bar', calorie: 480 }] }] });
  assert.equal(q.e.mancanti.length, 0);
  assert.equal(somma(a.prendi('pasto', q.e.pasti[0])!.d.voci).valori.energia_kcal, 480);
  assert.equal(
    senzaValori(leggi({ pasti: [{ titolo: 'Mela', alimenti: [{ nome: 'mela' }] }] }, ora), new Archivio()),
    true,
  );
  assert.throws(() => leggi({ ciba: 2 }, ora));
  const es = trovaJson(promptEsterno());
  assert.equal(leggi(es, ora).azioni.length, 3);
});

test('una cena incollata dopo mezzanotte è quella di ieri', () => {
  const notte = new Date(2026, 11, 24, 0, 32);
  const p = (o: object) => {
    const z = leggi({ pasti: [{ titolo: 'X', alimenti: [{ nome: 'x', grammi: 1, energia_kcal: 1 }], ...o }] }, notte)
      .azioni[0];
    return z.tipo === 'pasto' ? `${z.pasto.giorno} ${z.pasto.ora}` : '';
  };
  assert.equal(p({ momento: 'cena' }), '2026-12-23 20:15');
  assert.equal(p({}), '2026-12-24 00:32');
  assert.equal(p({ momento: 'cena', giorno: '2026-12-20' }), '2026-12-20 20:15');
});

test('band: notti, battito per ora e giorni portati poco; dopo settimane si dice che è ferma', () => {
  const t = (g: number, h: number, m = 0) => new Date(2026, 9, g, h, m).toISOString();
  const x = {
    days: [
      { date: '1999-05-21', steps: 98 },
      {
        date: '2026-10-05',
        steps: 9000,
        calories_kcal: 800,
        resting_hr_bpm: 56,
        hr_avg_bpm: 70,
        provenance: { steps: 'daily_summary' },
        coverage: { hr_avg_bpm: { observed_hours: 24 } },
        hr: [
          { time: t(5, 3), value: 50 },
          { time: t(5, 3, 20), value: 54 },
          { time: t(5, 9), value: 90 },
        ],
        sleep: {
          total_minutes: 90,
          deep_minutes: 40,
          light_minutes: 50,
          rem_minutes: null,
          start: t(4, 23, 30),
          end: t(5, 1, 10),
          stages: [
            { stage: 'light', start: t(4, 23, 30), end: t(5, 0) },
            { stage: 'light', start: t(5, 0), end: t(5, 0, 20) },
            { stage: 'deep', start: t(5, 0, 30), end: t(5, 1, 10) },
          ],
        },
      },
      {
        date: '2026-10-06',
        steps: 300,
        hr_avg_bpm: 80,
        provenance: { steps: 'activity_samples_partial' },
        coverage: { hr_avg_bpm: { observed_hours: 5 } },
      },
    ],
  };
  const r = righeBand(x, 1);
  assert.equal(r.length, 2);
  const [a, b] = r.map(z => z.d);
  assert.equal(a.battito_ore![3], 52);
  assert.equal(a.battito_ore![9], null);
  assert.deepEqual([a.sonno_da, a.sonno_a, a.fasi], ['23:30', '01:10', 'l50s10p40']);
  assert.equal(a.sonno_rem_min, undefined);
  assert.equal(b.passi, 300);
  assert.equal(pocoPortata(b), true);
  assert.equal(pocoPortata(a), false);
  const ar = new Archivio();
  for (const z of r) ar.accogli(z);
  const s = statoBand(ar, '2026-12-24')!;
  assert.equal(s.ferma, true);
  assert.equal(quantoFa(s.ultimo, '2026-12-24'), '3 mesi fa');
  const testo = datiPerAnalisi(ar, 30, '2026-12-24');
  assert.match(testo, /dal 2026-09-07 al 2026-10-06/);
  assert.match(testo, /Non la porto dal 2026-10-06/);
  assert.match(testo, /"sonno":"23:30-01:10"/);
  assert.doesNotMatch(testo, /battito_ore/);
});

test('la lettura di un periodo porta al modello i giorni scelti, non gli ultimi sette', async () => {
  const { messaggio } = await import('../nucleo/prompt.ts');
  const a = new Archivio();
  applica(
    a,
    leggi(
      {
        pasti: [
          {
            titolo: 'Riso e ceci',
            giorno: '2026-10-12',
            ora: '13:00',
            alimenti: [{ nome: 'riso', grammi: 200, per_100g: { energia_kcal: 130, proteine_g: 3, fibra_g: 1 } }],
          },
        ],
      },
      ora,
    ),
    { fonte: { tipo: 'json' } },
  ).righe.forEach(r => a.accogli(r));
  a.accogli({ t: 'band', id: '2026-10-13', agg: 1, d: { passi: 10074 } });
  const m = messaggio(a, {
    testo: 'x',
    giornoMostrato: '2026-12-23',
    periodo: { da: '2026-09-28', a: '2026-10-27' },
    adesso: ora,
  });
  assert.match(m, /1 su 30/);
  assert.match(m, /2026-10-12: 260 kcal.*13:00 Riso e ceci/);
  assert.match(m, /10074 passi/);
  assert.match(m, /Fibra 2 di 25 g/);
  assert.match(m, /finito 2 mesi fa/);
  assert.match(datiPerAnalisi(a, 30, '2026-12-23', '2026-10-27'), /dal 2026-09-28 al 2026-10-27/);
});

test('il meno toglie l’ultima cosa segnata, acqua e caffeina separate', async () => {
  const { ultimoSorso, bereDel } = await import('../nucleo/calcoli.ts');
  const a = new Archivio();
  const g = '2026-12-24';
  const m = (id: string, agg: number, nome: string, ml: number, caffeina_mg?: number) =>
    a.accogli({ t: 'sorso', id, agg, d: { giorno: g, ora: '14:56', nome, ml, caffeina_mg } });
  m('b', 3, 'Acqua', 200);
  m('a', 1, 'Acqua', 500);
  m('c', 2, 'Espresso', 30, 63);
  m('d', 4, 'Deca', 30, 0);
  assert.equal(ultimoSorso(a, g, true)!.id, 'c');
  assert.equal(ultimoSorso(a, g, false)!.id, 'd');
  const u = a.righe.get('sorso/c')!;
  a.accogli({ ...u, via: true, agg: 9 });
  assert.equal(ultimoSorso(a, g, true), undefined);
  assert.equal(bereDel(a, g).caffeina, 0);
  assert.equal(ultimoSorso(a, '2026-12-23', false), undefined);
});

test('cambio dell’ora: il riepilogo finito sul giorno prima torna al suo giorno', () => {
  const g = (date: string, steps: number, serie: number, kcal: number) => ({
    date,
    steps,
    calories_kcal: kcal,
    provenance: { steps: 'daily_summary' },
    steps_series: [{ time: `${date}T10:00:00Z`, value: serie }],
  });
  const r = righeBand(
    {
      days: [
        g('2026-10-24', 10409, 10409, 598),
        g('2026-10-25', 5433, 4180, 460),
        g('2026-10-26', 2735, 5433, 442),
        {
          date: '2026-10-27',
          steps: 2735,
          provenance: { steps: 'activity_samples_partial' },
          steps_series: [{ time: '2026-10-27T10:00:00Z', value: 2735 }],
        },
      ],
    },
    1,
  );
  assert.deepEqual(
    r.map(x => [x.id.slice(8), x.d.passi, x.d.kcal]),
    [
      ['24', 10409, 598],
      ['25', 4180, undefined],
      ['26', 5433, 460],
      ['27', 2735, 442],
    ],
  );
});

test('il corpo cambia il cibo: movimento solo in su, a giornata in corso confronta con quell’ora, allenamento senza doppi conti', async () => {
  const C = await import('../nucleo/corpo.ts');
  const a = new Archivio();
  a.accogli({ t: 'profilo', id: 'io', agg: 1, d: { energia_kcal: 2400, acqua_ml: 2000 } });
  const ore = Array(24)
    .fill(0)
    .map((_, h) => (h >= 8 && h < 18 ? 500 : 0));
  let n = 1;
  const band = (id: string, d: object) => a.accogli({ t: 'band', id, agg: ++n, d: { ore: 24, ...d } });
  for (let g = 1; g <= 20; g++)
    band(`2026-12-${String(g).padStart(2, '0')}`, {
      passi: 5000,
      kcal: 600,
      passi_ore: ore,
      sonno_min: 480,
      sonno_da: '00:30',
      sonno_a: '08:30',
      battito_riposo: 55,
    });
  assert.equal(C.obiettivo(a, '2026-12-21').energia, 2400);
  band('2026-12-21', { passi: 12000, kcal: 1000 });
  const o = C.obiettivo(a, '2026-12-21');
  assert.deepEqual([o.base, o.extra, o.energia, o.movimento.da], [2400, 200, 2600, 'band']);
  assert.equal(C.acquaDi(a, '2026-12-21').ml, 2400);
  band('2026-12-22', { passi: 900, kcal: 200 });
  assert.equal(C.obiettivo(a, '2026-12-22').energia, 2400);
  // Alle 13 si è di solito a metà dei passi: 500 kcal a quell'ora sono 200 in più del solito, non 100 in meno.
  band('2026-12-23', { passi: 4000, kcal: 500, fino: '13:00' });
  assert.equal(C.obiettivo(a, '2026-12-23', new Date(2026, 11, 23, 13)).extra, 100);
  const att = (id: string, giorno: string, kcal: number) =>
    a.accogli({ t: 'attivita', id, agg: 1, d: { giorno, ora: '18:00', nome: 'Trazioni', kcal } });
  att('x', '2026-12-21', 300);
  assert.equal(C.obiettivo(a, '2026-12-21').extra, 200);
  att('y', '2026-12-24', 300);
  assert.deepEqual(
    [C.obiettivo(a, '2026-12-24').extra, C.obiettivo(a, '2026-12-24').movimento.da],
    [140, 'allenamento'], // un po' meno: ce n'era già uno nel mese prima
  );
  a.accogli({ t: 'band', id: '2026-12-24~salute', agg: 1, d: { passi: 9000 } });
  band('2026-12-24', { passi: 7000, sonno_min: 300 });
  assert.equal(bandDi(a, '2026-12-24')!.passi, 9000);
  assert.equal(bandDi(a, '2026-12-24')!.sonno_min, 300);
  assert.equal(C.quadro(a, '2026-12-24').notte!.corta, true);
});

test('le abitudini sono quelle recenti: un’altra stagione non conta, e un allenamento di un giorno intero non è vero', async () => {
  const C = await import('../nucleo/corpo.ts');
  const { allenamentoStrano } = await import('../nucleo/band.ts');
  const a = new Archivio();
  const n = (id: string, da: string) =>
    a.accogli({ t: 'band', id, agg: 1, d: { sonno_min: 450, sonno_da: da, sonno_a: '09:00', ore: 24, passi: 4000 } });
  for (let g = 1; g <= 25; g++) n(`2026-08-${String(g).padStart(2, '0')}`, '04:30');
  for (let g = 1; g <= 8; g++) n(`2026-11-${String(g).padStart(2, '0')}`, '01:00');
  assert.equal(C.abitudini(a, '2026-12-24')!.letto, 25);
  assert.equal(C.abitudini(a, '2026-12-24')!.notti, 8);
  assert.deepEqual(
    [{ minuti: 1736, kcal: 3 }, { minuti: 40, kcal: 220 }, { minuti: 45 }, { minuti: 90, kcal: 5 }].map(
      allenamentoStrano,
    ),
    [true, false, false, true],
  );
});

test('caffeina e sonno: la soglia rispetta lo studio, e l’ora dipende da quando ti addormenti', async () => {
  const C = await import('../nucleo/corpo.ts');
  const a = new Archivio();
  const mattina = new Date(2026, 11, 24, 5);
  const e = C.caffe(a, '2026-12-24', 107, mattina);
  assert.equal(e.noto, false);
  assert.ok(24 - e.entro! >= 8 && 24 - e.entro! <= 8.8, `${e.entro}`);
  assert.ok(Math.abs(24 - C.caffe(a, '2026-12-24', 217.5, mattina).entro! - 13.2) < 0.4);
  a.accogli({
    t: 'band',
    id: '2026-12-20',
    agg: 1,
    d: { sonno_min: 480, sonno_da: '01:00', sonno_a: '09:00', ore: 24 },
  });
  const t = C.caffe(a, '2026-12-24', 107, mattina);
  assert.ok(Math.abs(t.entro! - e.entro! - 1) < 0.01);
  for (const [i, h] of ['17:00', '18:00', '19:00'].entries())
    a.accogli({
      t: 'sorso',
      id: `c${i}`,
      agg: 1,
      d: { giorno: '2026-12-24', ora: h, nome: 'Moka', ml: 50, caffeina_mg: 95 },
    });
  assert.equal(C.caffe(a, '2026-12-24', 63).entro, null);
  const b = new Archivio();
  b.accogli({
    t: 'sorso',
    id: 'x',
    agg: 1,
    d: { giorno: '2026-12-24', ora: '16:00', nome: 'Moka', ml: 50, caffeina_mg: 100 },
  });
  const q = C.caffe(b, '2026-12-24', 63, new Date(2026, 11, 24, 16, 20));
  assert.ok(q.aLetto < 35 && q.entro === null, 'quasi pieno: niente orari assurdi');
  assert.equal(C.caffe(new Archivio(), '2026-12-24', 63, new Date(2026, 11, 24, 22)).entro, null);
});

test('giorni completi e consumo vero: dal peso e dai pasti, solo con abbastanza dati', async () => {
  const C = await import('../nucleo/corpo.ts');
  const a = new Archivio();
  a.accogli({ t: 'profilo', id: 'io', agg: 1, d: { energia_kcal: 2400, ritmo_kg: 0.2 } });
  const voce = (k: number) => [
    { nome: 'x', alimento: 'x', grammi: 100, come: 'detta' as const, per100: { energia_kcal: k } },
  ];
  const p = (g: string, momento: 'pranzo' | 'cena', k: number) =>
    a.accogli({
      t: 'pasto',
      id: g + momento,
      agg: 1,
      d: {
        giorno: g,
        ora: momento === 'pranzo' ? '13:00' : '20:00',
        momento,
        titolo: 'x',
        voci: voce(k),
        fonte: { tipo: 'mano' },
        creato: 1,
      },
    });
  p('2026-11-30', 'pranzo', 900);
  assert.deepEqual(C.completo(a, '2026-11-30'), { si: false, detto: false });
  a.accogli({ t: 'giorno', id: '2026-11-30', agg: 2, d: { completo: true } });
  assert.deepEqual(C.completo(a, '2026-11-30'), { si: true, detto: true });
  assert.equal(C.obiettivo(a, '2026-12-21').base, 2400);
  for (let i = 1; i <= 21; i++) {
    const g = `2026-12-${String(i).padStart(2, '0')}`;
    p(g, 'pranzo', 1000);
    if (i % 4) p(g, 'cena', 1200);
  }
  for (const [g, kg] of [
    [1, 60],
    [8, 60.1],
    [15, 60.2],
    [21, 60.3],
  ] as const)
    a.accogli({ t: 'peso', id: `p${g}`, agg: 1, d: { giorno: `2026-12-${String(g).padStart(2, '0')}`, kg } });
  const c = C.consumo(a, '2026-12-21');
  // Il giorno dell'ultima pesata non conta: quel peso non lo racconta ancora.
  assert.equal(c.giorni, 15);
  assert.equal(Math.round(c.mangiato!), 2200);
  assert.ok(Math.abs(c.ritmo! - 0.104) < 0.005, `${c.ritmo}`);
  assert.ok(Math.abs(c.kcal! - 2086) < 8, `${c.kcal}`);
  const o = C.obiettivo(a, '2026-12-21');
  assert.deepEqual([o.adattato, o.base], [true, 2300]);
  a.accogli({ t: 'profilo', id: 'io', agg: 3, d: { energia_kcal: 2400, obiettivo_fisso: true } });
  assert.equal(C.obiettivo(a, '2026-12-21').base, 2400);
});

test('tabella ufficiale: conferma, riempie e non tocca etichette; un nome giusto con numeri strani si segnala', async () => {
  const T = await import('../nucleo/tabella.ts');
  const t = T.apriTabella(JSON.parse(readFileSync(new URL('../nucleo/tabella.json', import.meta.url), 'utf8')));
  const al = (nome: string, per100: object, fonte: 'stima' | 'etichetta' = 'stima') => ({ nome, per100, fonte });
  const riso = T.verifica(
    t,
    al('riso bianco, cotto', { energia_kcal: 130, proteine_g: 2.7, carboidrati_g: 28, grassi_g: 0.3 }),
    'white rice, cooked',
  );
  assert.equal(riso.tabella!.esito, 'usata');
  assert.equal(riso.fonte, 'catalogo');
  assert.ok(riso.per100.magnesio_mg! > 0);
  assert.equal(
    T.verifica(t, al('riso bianco, cotto', { energia_kcal: 130 }, 'etichetta'), 'white rice, cooked').tabella,
    undefined,
  );
  const strano = T.verifica(
    t,
    al('riso bianco, cotto', { energia_kcal: 340, proteine_g: 7, carboidrati_g: 77, grassi_g: 1 }),
    'white rice, cooked',
  );
  assert.equal(strano.tabella!.esito, 'diversa');
  assert.equal(strano.per100.energia_kcal, 340);
  assert.equal(T.verifica(t, al('kebab', { energia_kcal: 220 }), 'doner kebab').tabella, undefined);
});

test('lo stesso messaggio capito due volte non raddoppia, e il codice a barre si legge e si traduce', async () => {
  const a = new Archivio();
  const l = () =>
    leggi(
      {
        azioni: [
          { tipo: 'pasto', titolo: 'Mela', alimenti: [{ nome: 'mela', grammi: 150, per_100g: { energia_kcal: 52 } }] },
          { tipo: 'bere', nome: 'Acqua', ml: 200 },
          { tipo: 'giorno_completo', giorno: '2026-12-23', completo: true },
        ],
      },
      ora,
    );
  for (let i = 0; i < 2; i++)
    applica(a, l(), { fonte: { tipo: 'api' }, seme: 'msg-1' }).righe.forEach(r => a.accogli(r));
  assert.equal(a.tutte('pasto').length, 1);
  assert.equal(a.tutte('sorso').length, 1);
  assert.equal(a.prendi('giorno', '2026-12-23')!.d.completo, true);
  assert.equal(leggi({ ciba: 2, giorno_completo: true }, ora).azioni[0].tipo, 'giorno_completo');
  const E = await import('../nucleo/ean.ts');
  const codice = '8076800195057';
  assert.equal(E.controllo(codice), true);
  const w = 640,
    h = 80,
    px = new Uint8ClampedArray(w * h * 4).fill(235);
  let x = 120,
    nero = true;
  for (const s of E.strisce(codice)) {
    if (nero)
      for (let y = 0; y < h; y++) for (let k = x; k < x + s * 4; k++) px.fill(20, (y * w + k) * 4, (y * w + k) * 4 + 3);
    x += s * 4;
    nero = !nero;
  }
  assert.equal(E.leggiImmagine(px, w, h), codice);
  const p = E.daOpenFoodFacts(codice, {
    product: {
      product_name_it: 'Spaghetti n.5',
      brands: 'Barilla',
      nutriments: { 'energy-kcal_100g': 359, proteins_100g: 13, salt_100g: 0.013, iron_100g: 0.0013 },
      serving_quantity: '80',
    },
  })!;
  assert.equal(p.d.nome, 'Spaghetti n.5 Barilla');
  assert.deepEqual(
    [p.d.per100.energia_kcal, p.d.per100.sodio_mg, p.d.per100.ferro_mg, p.d.per100.grassi_g, p.porzione],
    [359, 5.2, 1.3, undefined, 80],
  );
  assert.equal(E.daOpenFoodFacts('1', { status: 0 }), null);
});

test('una copia al giorno, riapribile', async () => {
  const { copiaGiornaliera } = await import('../server/copie.ts');
  const { Deposito } = await import('../server/deposito.ts');
  const d = mkdtempSync(join(tmpdir(), 'ciba-copia-'));
  const dep = new Deposito(d);
  assert.equal(copiaGiornaliera(dep, d), false);
  applica(
    dep.archivio,
    leggi({ pasti: [{ titolo: 'Mela', alimenti: [{ nome: 'mela', grammi: 1, energia_kcal: 1 }] }] }, ora),
    { fonte: { tipo: 'json' } },
  ).righe.forEach(r => dep.scrivi([r]));
  assert.equal(copiaGiornaliera(dep, d), true);
  assert.equal(copiaGiornaliera(dep, d), false);
  assert.equal(
    (JSON.parse(readFileSync(join(d, 'copie/ciba-ultima.json'), 'utf8')) as { righe: Riga[] }).righe.filter(
      r => r.t === 'pasto',
    ).length,
    1,
  );
  dep.db.close();
});

test('una copia più piena non si sovrascrive con un diario che ha perso le righe', async () => {
  const { copiaGiornaliera } = await import('../server/copie.ts');
  const { Deposito } = await import('../server/deposito.ts');
  const d = mkdtempSync(join(tmpdir(), 'ciba-copia-'));
  mkdirSync(join(d, 'copie'));
  const piena = JSON.stringify({
    ciba_copia: 1,
    righe: Array.from({ length: 40 }, (_, i) => ({ t: 'pasto', id: `${i}` })),
  });
  for (const f of ['ciba-ultima.json', 'ciba-2026-12.json']) writeFileSync(join(d, 'copie', f), piena);
  const dep = new Deposito(d);
  applica(
    dep.archivio,
    leggi({ pasti: [{ titolo: 'Mela', alimenti: [{ nome: 'mela', grammi: 1, energia_kcal: 1 }] }] }, ora),
    { fonte: { tipo: 'json' } },
  ).righe.forEach(r => dep.scrivi([r]));
  assert.equal(copiaGiornaliera(dep, d, new Date(2026, 11, 31, 6, 28)), true);
  for (const f of ['ciba-ultima.json', 'ciba-2026-12.json']) {
    assert.equal(readFileSync(join(d, 'copie', f), 'utf8'), piena);
    assert.ok(readFileSync(join(d, 'copie', f.replace('.json', '-2.json')), 'utf8').includes('Mela'));
  }
  dep.db.close();
});

test('due copie dello stesso diario si completano a vicenda, anche se una si è svuotata', () => {
  const r = (id: string, agg: number, via?: boolean) =>
    ({ t: 'nota', id, agg, d: { testo: id }, ...(via ? { via } : {}) }) as unknown as Riga;
  const piena = [r('a', 1), r('b', 5, true), r('c', 3)];
  const vuota = unisciCopie(piena, []);
  assert.deepEqual(vuota.intera, piena);
  assert.deepEqual([vuota.mancaAdA, vuota.mancaAB], [[], piena]);
  // Una riga tolta resta tolta, una corretta altrove arriva.
  const m = unisciCopie(piena, [r('b', 2), r('c', 9), r('d', 1)]);
  assert.deepEqual(
    m.intera.map(x => [x.id, x.agg, !!x.via]),
    [
      ['a', 1, false],
      ['b', 5, true],
      ['c', 9, false],
      ['d', 1, false],
    ],
  );
  assert.deepEqual(
    [m.mancaAdA.map(x => x.id), m.mancaAB.map(x => x.id)],
    [
      ['c', 'd'],
      ['a', 'b'],
    ],
  );
  assert.deepEqual(unisciCopie(piena, structuredClone(piena)).mancaAB, []);
});

test('Health Connect: i giorni letti dal telefono diventano righe a parte e si uniscono a quelli della band', () => {
  const t = (g: number, h: number, m = 0) => new Date(2026, 11, g, h, m).toISOString();
  const ore = Array(24)
    .fill(0)
    .map((_, h) => (h >= 9 && h < 19 ? 500 : 0));
  const hr = ore.map((_, h) => (h >= 9 && h < 19 ? 85 : null));
  const r = righeBand(
    {
      fonte: 'salute',
      days: [
        {
          date: '2026-12-23',
          steps: 5000,
          steps_hours: ore,
          calories_kcal: 300.4,
          resting_hr_bpm: 57,
          hr_avg_bpm: 85,
          hr_hours: hr,
          sleep: {
            start: t(23, 0, 40),
            end: t(23, 8),
            total_minutes: 430,
            deep_minutes: 60,
            rem_minutes: 230,
            light_minutes: 140,
            stages: [
              { stage: 'light', start: t(23, 0, 40), end: t(23, 3) },
              { stage: 'deep', start: t(23, 3), end: t(23, 4) },
              { stage: 'awake', start: t(23, 4), end: t(23, 4, 10) },
              { stage: 'rem', start: t(23, 4, 10), end: t(23, 8) },
            ],
          },
        },
        { date: '2026-12-24', steps: 1200, until: t(24, 13) },
      ],
    },
    1,
  );
  assert.deepEqual(
    r.map(x => x.id),
    ['2026-12-23~salute', '2026-12-24~salute'],
  );
  const d = r[0].d;
  assert.deepEqual(
    [d.passi, d.kcal, d.battito_riposo, d.ore, d.sonno_da, d.sonno_a, d.fasi],
    [5000, 300, 57, 10, '00:40', '08:00', 'l140p60s10r230'],
  );
  assert.equal(d.passi_ore![10], 500);
  assert.equal(r[1].d.fino, '13:00');
  const a = new Archivio();
  r.forEach(x => a.accogli(x));
  a.accogli({ t: 'band', id: '2026-12-23', agg: 1, d: { passi: 6200, battito_riposo: 55 } });
  const u = bandDi(a, '2026-12-23')!;
  assert.deepEqual([u.passi, u.battito_riposo, u.kcal, u.sonno_min], [6200, 55, 300, 430]);
  assert.equal(statoBand(a, '2026-12-24')!.giorni, 2);
});

test('fornitori in ordine: si passa al successivo, chi ha finito la quota si salta, e la coda aspetta solo se può servire', async () => {
  const { aggiungi, chiediATutti, inOrdine, indirizzoBuono } = await import('../nucleo/cervelli.ts');
  const { ErroreMotore } = await import('../nucleo/motori.ts');
  const c = (id: string, acceso = true): Cervello => ({
    id,
    fornitore: 'openai',
    base: 'https://x.y/v1',
    modello: 'm',
    acceso,
  });
  const l = [c('a'), c('spento', false), c('b'), c('ultimo')];
  const chi: string[] = [];
  let salvato = 0;
  const x = await chiediATutti(
    l,
    false,
    async z => {
      chi.push(z.id);
      if (z.id === 'a') throw new ErroreMotore('quota', 'Credito finito.');
      return z.id;
    },
    () => salvato++,
  );
  assert.equal(x, 'b');
  assert.deepEqual(chi, ['a', 'b']);
  assert.equal(salvato, 2);
  assert.equal(l[2].usi, 1);
  assert.equal(l[0].esito!.ok, false);
  assert.ok(l[0].pausa! > Date.now() + 25 * 60_000);
  assert.deepEqual(
    inOrdine(l, false).map(z => z.id),
    ['b', 'ultimo', 'a'],
  );
  await assert.rejects(
    chiediATutti(
      [c('q')],
      true,
      async () => {
        throw new ErroreMotore('immagini', 'Non vede le foto.');
      },
      () => {},
    ),
    /foto/,
  );
  await assert.rejects(
    chiediATutti(
      [c('k'), c('r')],
      false,
      async z => {
        throw new ErroreMotore(z.id === 'k' ? 'chiave' : 'rete', z.id === 'k' ? 'Chiave rifiutata.' : 'Non risponde.');
      },
      () => {},
    ),
    (e: InstanceType<typeof ErroreMotore>) => e.causa === 'rete' && /Chiave/.test(e.message),
  );
  await assert.rejects(
    chiediATutti(
      [],
      false,
      async () => 1,
      () => {},
    ),
    /imposta un provider API/,
  );
  assert.deepEqual(
    aggiungi([c('spento', false)], c('x')).map(z => z.id),
    ['x', 'spento'],
  );
  assert.deepEqual(
    aggiungi([c('a'), c('spento', false)], c('x')).map(z => z.id),
    ['a', 'x', 'spento'],
  );
  assert.equal(indirizzoBuono('http://esempio.it/v1'), false);
  assert.equal(indirizzoBuono('http://192.168.1.5:1234/v1'), true);
  for (const x of ['http://10.evil.com/v1', 'http://10.1.evil.com/v1', 'http://127.0.0.1.evil.com/v1', 'ftp://x'])
    assert.equal(indirizzoBuono(x), false, x);
});

test(
  'fornitori sul computer: la chiave entra e non esce, non segue un altro indirizzo, e la vecchia configurazione diventa la lista',
  { timeout: 15_000 },
  async t => {
    const f = createServer(async (q, r) => {
      let b = '';
      for await (const x of q) b += x;
      r.setHeader('content-type', 'application/json');
      if (q.headers.authorization !== 'Bearer segreta-1234') {
        r.statusCode = 401;
        return r.end('{"error":{"message":"no"}}');
      }
      r.end(
        q.url!.endsWith('/models')
          ? '{"data":[{"id":"uno"},{"id":"due"}]}'
          : JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
      );
    });
    await new Promise<void>(s => f.listen(18611, '127.0.0.1', s));
    const d = mkdtempSync(join(tmpdir(), 'ciba-cerv-'));
    const cfg = join(d, 'c.json');
    writeFileSync(
      cfg,
      JSON.stringify({
        chiave: 'k',
        band: false,
        preferito: 'api',
        api: { fornitore: 'altro', base: 'http://127.0.0.1:18611/v1', modello: 'uno', chiave: 'segreta-1234' },
      }),
    );
    const p = spawn('node', ['server/server.ts'], {
      env: { ...process.env, CIBA_DATI: d, CIBA_CONFIG: cfg, CIBA_PORTA: '18612', CIBA_SOLO_LOCALE: '1' },
    });
    t.after(() => {
      p.kill();
      f.close();
    });
    const u = 'http://127.0.0.1:18612';
    for (let i = 0; i < 60; i++) {
      try {
        await fetch(`${u}/api/stato`);
        break;
      } catch {
        await new Promise(s => setTimeout(s, 80));
      }
    }
    const fai = async (c: object) => {
      const r = await fetch(`${u}/api/cervelli`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(c),
      });
      return { s: r.status, testo: await r.text() };
    };
    const s0 = await (await fetch(`${u}/api/stato`)).text();
    assert.doesNotMatch(s0, /segreta/);
    assert.deepEqual(
      (JSON.parse(s0) as { cervelli: { id: string; coda?: string; acceso: boolean }[] }).cervelli.map(c => [
        c.id,
        c.coda,
        c.acceso,
      ]),
      [['prima', '1234', true]],
    );
    assert.match((await fai({ azione: 'prova', id: 'prima' })).testo, /"ms":\d/);
    assert.match(
      (
        await fai({
          azione: 'modelli',
          cervello: { id: 'prima', fornitore: 'altro', base: 'http://127.0.0.1:18611/v1', modello: '' },
        })
      ).testo,
      /"due"/,
    );
    const via = await fai({
      azione: 'modelli',
      cervello: { id: 'prima', fornitore: 'altro', base: 'https://altrove.example/v1', modello: '' },
    });
    assert.equal(via.s, 400);
    assert.match(via.testo, /serve la sua chiave/);
    const n = await fai({
      azione: 'salva',
      chiave: 'sbagliata-9999',
      cervello: {
        id: 'due-prova',
        fornitore: 'altro',
        base: 'http://127.0.0.1:18611/v1',
        modello: 'due',
        acceso: true,
      },
    });
    assert.equal(n.s, 200);
    assert.doesNotMatch(n.testo, /sbagliata/);
    const q = await fai({ azione: 'prova', id: 'due-prova' });
    assert.equal(q.s, 502);
    assert.match(q.testo, /non viene accettata/);
    await fai({ azione: 'ordine', ids: ['prima', 'due-prova'] });
    const fin = JSON.parse((await fai({ azione: 'togli', id: 'due-prova' })).testo) as { cervelli: { id: string }[] };
    assert.deepEqual(
      fin.cervelli.map(c => c.id),
      ['prima'],
    );
    assert.doesNotMatch(readFileSync(cfg, 'utf8'), /sbagliata/);
  },
);

// ---- spesa, dispensa e settimana ----
const { compra, inCasa, leggiSpesa, stessaCosa } = await import('../nucleo/dispensa.ts');
const { dieta, escluso, spesa } = await import('../nucleo/spesa.ts');
const { piatti, promptSpesa } = await import('../nucleo/idea.ts');
const { SCAFFALE, gruppoDi, valoriDi } = await import('../nucleo/scaffale.ts');
const { daRaccontare, frasi, settimana } = await import('../nucleo/settimana.ts');
const conPasti = (l: [string, string, [string, number][]][]) => {
  const a = new Archivio();
  l.forEach(([giorno, o, voci], i) =>
    a.accogli({
      t: 'pasto',
      id: `p${i}`,
      agg: 1,
      d: {
        giorno,
        ora: o,
        momento: o < '16' ? 'pranzo' : 'cena',
        titolo: 'x',
        voci: voci.map(([nome, grammi]) => ({
          nome,
          alimento: nome,
          grammi,
          come: 'detta' as const,
          per100: { energia_kcal: 200, proteine_g: 10, fibra_g: 1, calcio_mg: 20 },
        })),
        fonte: { tipo: 'mano' },
        creato: i,
      },
    }),
  );
  return a;
};
const metteInCasa = (a: InstanceType<typeof Archivio>, id: string, nome: string, giorno: string, x = {}) =>
  a.accogli({ t: 'dispensa', id, agg: 1, d: compra(nome, giorno, '09:00', x) });
test('la dispensa si scala con quello che mangi, perde fiducia col tempo e sparisce da sola', () => {
  const a = conPasti([
    ['2026-12-10', '08:00', [['uova sode', 110]]],
    [
      '2026-12-10',
      '13:00',
      [
        ['uova fritte', 110],
        ['pasta di semola, cotta', 230],
      ],
    ],
  ]);
  metteInCasa(a, 'u', 'Uova', '2026-12-10', { grammi: 360 });
  metteInCasa(a, 'p', 'Pasta', '2026-12-10', { grammi: 500 });
  metteInCasa(a, 'b', 'Insalata', '2026-12-10');
  const il = (g: number) => inCasa(a, new Date(2026, 11, g, 20));
  const uno = (g: number, id: string) => il(g).find(x => x.id === id);
  assert.equal(uno(10, 'u')!.mangiati, 110, 'le uova mangiate prima della spesa non contano');
  assert.equal(uno(10, 'p')!.mangiati, 100, 'la pasta cotta torna secca');
  assert.equal(uno(10, 'p')!.dice, 'c’è');
  assert.ok(uno(18, 'u')!.certo < uno(12, 'u')!.certo);
  assert.ok(!uno(15, 'b'), 'l’insalata dura cinque giorni');
  assert.ok(uno(30, 'p'));
  assert.equal(il(31).length + inCasa(a, new Date(2027, 0, 20)).length, 1);
  const f = conPasti([['2026-12-11', '13:00', [['petto di pollo, cotto', 300]]]]);
  metteInCasa(f, 'x', 'Pollo', '2026-12-10', { grammi: 400 });
  assert.equal(inCasa(f, new Date(2026, 11, 11, 20)).length, 0, 'finito del tutto: non si mostra');
  const due = conPasti([['2026-12-11', '13:00', [['tonno al naturale, sgocciolato', 100]]]]);
  metteInCasa(due, 'a', 'Tonno', '2026-12-09', { grammi: 80 });
  metteInCasa(due, 'b', 'Tonno', '2026-12-10', { grammi: 160 });
  assert.deepEqual(
    inCasa(due, new Date(2026, 11, 11, 20)).map(x => [x.id, x.mangiati]),
    [['b', 20]],
    'un boccone si toglie una volta sola',
  );
  assert.ok(stessaCosa('Pane', 'pane bianco'));
  assert.ok(!stessaCosa('Pollo', 'crocchette di pollo, cotte'));
  assert.ok(!stessaCosa('Pesce', 'pesche'));
  assert.ok(!stessaCosa('Latte', 'cioccolato al latte'));
});
test('la spesa scritta a mano o in JSON: basta il nome, e comprare non è mangiare', () => {
  assert.deepEqual(
    leggiSpesa('Ho comprato pane, 6 uova e due scatole di tonno; mezzo chilo di petto di pollo\nl’insalata'),
    [
      { nome: 'Pane' },
      { nome: 'Uova', grammi: 360 },
      { nome: 'Tonno', grammi: 160 },
      { nome: 'Petto di pollo', grammi: 500 },
      { nome: 'Insalata' },
    ],
  );
  assert.deepEqual(leggiSpesa(' , '), []);
  const a = new Archivio();
  const x = applica(
    a,
    leggi({ azioni: [{ tipo: 'comprato', cose: [{ nome: 'uova', grammi: 360, dura_giorni: 14 }, 'latte'] }] }, ora),
    { fonte: { tipo: 'api' }, seme: 'm' },
  );
  assert.deepEqual(
    x.righe.map(r => r.t),
    ['dispensa', 'dispensa'],
  );
  x.righe.forEach(r => a.accogli(r));
  assert.equal(a.tutte('dispensa')[0].d.dura, 14);
  assert.equal(x.pasti.length, 0);
  applica(a, leggi({ azioni: [{ tipo: 'finito', nomi: ['latte'] }] }, ora), { fonte: { tipo: 'api' } }).righe.forEach(
    r => a.accogli(r),
  );
  assert.deepEqual(
    a
      .tutte('dispensa')
      .filter(r => !r.d.finito)
      .map(r => r.d.nome),
    ['Uova'],
  );
  assert.equal(leggi({ ciba: 2, comprato: ['pane', { nome: 'riso', grammi: 1000 }] }, ora).azioni.length, 2);
  assert.ok(sembraJson('{"comprato":["pane"]}'));
});
test('la dieta trova che cosa manca e che cosa si ripete, e quello che non mangi si riconosce', () => {
  const g = ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'];
  const a = conPasti(
    g.flatMap(
      x =>
        [
          [
            x,
            '13:00',
            [
              ['pane bianco', 300],
              ['uova fritte', 200],
            ],
          ],
          [x, '20:00', [['pasta di semola, cotta', 400]]],
        ] as [string, string, [string, number][]][],
    ),
  );
  const s = spesa(a, ora);
  assert.deepEqual(s.dieta.mancano.map(m => m.k).sort(), ['calcio_mg', 'fibra_g']);
  assert.ok(s.ripetuti.some(c => c.nome === 'uova'));
  a.accogli({ t: 'ricordo', id: 'r', agg: 1, d: { testo: 'È allergico alle noci e alle arachidi' } });
  a.accogli({ t: 'ricordo', id: 'q', agg: 1, d: { testo: 'Non mangia pesce' } });
  const tolti = SCAFFALE.filter(x => escluso(a, x));
  for (const x of ['noci', 'arachidi', 'burro-arachidi', 'mandorle', 'sgombro', 'salmone'])
    assert.ok(
      tolti.some(t => t.id === x),
      x,
    );
  assert.ok(!tolti.some(t => t.gruppo === 'verdura'));
  a.accogli({
    t: 'ricordo',
    id: 'l',
    agg: 1,
    d: { testo: 'Adora i legumi, beve il latte senza zucchero e non è intollerante al lattosio' },
  });
  assert.ok(
    !escluso(
      a,
      SCAFFALE.find(x => x.id === 'latte')!,
    ),
  );
  assert.ok(
    !escluso(
      a,
      SCAFFALE.find(x => x.id === 'fagioli')!,
    ),
  );
  for (const x of SCAFFALE) {
    assert.ok(valoriDi(x).energia_kcal != null, x.id);
    assert.ok(x.e.test(x.nome.toLowerCase()), x.nome);
    assert.equal(gruppoDi(x.nome), x.gruppo, x.nome);
  }
});
test('la settimana: dalla domenica sera, solo con almeno due giorni, e senza inventare medie', () => {
  const a = conPasti([
    ['2026-12-14', '13:00', [['pane', 200]]],
    ['2026-12-14', '20:00', [['uova', 200]]],
    ['2026-12-16', '13:00', [['pane', 100]]],
  ]);
  assert.equal(daRaccontare(a, new Date(2026, 11, 20, 17)), null);
  assert.equal(daRaccontare(a, new Date(2026, 11, 20, 18)), '2026-12-14');
  assert.equal(daRaccontare(a, new Date(2026, 11, 23, 23)), '2026-12-14');
  assert.equal(daRaccontare(a, new Date(2026, 11, 24, 9)), null);
  assert.equal(daRaccontare(a, new Date(2026, 11, 27, 20)), null);
  const s = settimana(a, '2026-12-14', new Date(2026, 11, 20, 19));
  assert.deepEqual([s.segnati, s.completi, s.proteine, s.diversi], [2, 1, 40, 2]);
  assert.equal(s.prima, null);
  assert.match(frasi(s).join(' '), /40 g di proteine al giorno/);
  assert.equal(dieta(a, '2026-12-20', '2026-12-14').giorni.length, 2);
  assert.equal(settimana(a, '2026-11-02', ora).proteine, null);
});

// ---- scontrino, prezzi e segnare più in fretta ----
const { cercaPasti, oraSolita, soliti } = await import('../nucleo/calcoli.ts');
const { buco } = await import('../nucleo/corpo.ts');
const { soldi } = await import('../nucleo/spesa.ts');
const { esempioScontrino, schemaFormato: schemaS } = await import('../nucleo/formato.ts');
const presi = (t: string, spesa = false) =>
  leggi(trovaJson(t), ora, spesa).azioni.map(z => {
    assert.equal(z.tipo, 'comprato');
    const { tipo: _, ...x } = z as Extract<typeof z, { tipo: 'comprato' }>;
    return x;
  });
test('lo scontrino in JSON: il formato di Ciba e quelli che inventano le altre app', () => {
  const e = presi(esempioScontrino());
  assert.deepEqual(
    e[0],
    {
      nome: 'Uova',
      giorno: '2026-12-23',
      ora: '18:32',
      negozio: 'Lidl',
      scontrino: '2026-12-23 18:32',
      grammi: 360,
      dura: 18,
      prezzo: 1.99,
    },
    'una data nel futuro diventa oggi',
  );
  const p = schemaS().properties;
  for (const k of Object.keys(JSON.parse(esempioScontrino()).comprato[0]))
    assert.ok(k in p.comprato.items.properties, k);
  for (const k of Object.keys(JSON.parse(esempioScontrino()).scontrino)) assert.ok(k in p.scontrino.properties, k);
  const g = presi(
    '{"store":"Conad","date":"21/12/26","time":"18.05","items":[{"name":"PETTO POLLO","quantity":"0,412 kg","price":"4,11"},{"name":"MOZZARELLA 2x125g","price":1.78},{"name":"SACCHETTO BIO","price":0.1},{"name":"Sconto","price":-0.5},{"name":"Uova","qty":6,"price":1.5},{"name":"Detersivo piatti","price":2},{"name":"TOTALE","price":9.9}]}',
  );
  assert.deepEqual(
    g.map(x => [x.nome, x.grammi, x.prezzo]),
    [
      ['Petto pollo', 412, 4.11],
      ['Mozzarella', 250, 1.78],
      ['Uova', 360, 1.5],
    ],
  );
  assert.equal(g[0].scontrino, '2026-12-21 18:05');
  assert.equal(g[0].negozio, 'Conad');
  assert.equal(
    presi('{"scontrino":{"data":"2026-12-20","articoli":[{"nome":"pane","prezzo":1}]}}')[0].giorno,
    '2026-12-20',
  );
  assert.equal(presi('[{"nome":"pane"},{"nome":"latte 1L"}]', true)[1].grammi, 1000);
  assert.equal(presi('{"comprato":{"negozio":"Lidl","cose":["pane","riso"]}}').length, 2);
  assert.equal(
    presi('{"azioni":[{"tipo":"comprato","giorno":"2026-12-22","ora":"19:10","cose":[{"nome":"riso","kg":1}]}]}')[0]
      .grammi,
    1000,
  );
  // Un pasto resta un pasto, anche con chiavi generiche o incollato dalla pagina Spesa.
  assert.equal(leggi({ titolo: 'Merenda', alimenti: [{ nome: 'mela', grammi: 150 }] }, ora).azioni[0].tipo, 'pasto');
  assert.equal(leggi({ items: [{ name: 'rice', calories: 200 }], name: 'Rice' }, ora, true).azioni[0].tipo, 'pasto');
  assert.equal(leggi({ pasti: [{ titolo: 'x', alimenti: [{ nome: 'mela' }] }] }, ora, true).azioni[0].tipo, 'pasto');
  assert.ok(sembraJson('{"scontrino":{"giorno":"2026-12-24"}}'));
});
test('lo stesso scontrino due volte si aggiorna, non raddoppia; finito resta finito e i prezzi restano', () => {
  const a = new Archivio();
  const metti = (rs: Riga[]) => rs.forEach(r => a.accogli(r));
  const J = (n: string, p: number) =>
    leggi(
      {
        scontrino: { giorno: '2026-12-22', ora: '18:00' },
        comprato: [
          { nome: n, grammi: 400, prezzo: p },
          { nome: 'uova', grammi: 360, prezzo: 1.8 },
        ],
      },
      ora,
    );
  const m = { fonte: { tipo: 'json' as const } };
  const uno = applica(a, J('petto di pollo', 4), m);
  assert.equal(uno.rifatto, undefined);
  metti(uno.righe);
  metti(applica(a, leggi({ azioni: [{ tipo: 'finito', nomi: ['uova'] }] }, ora), m).righe);
  assert.deepEqual(
    inCasa(a, ora).map(x => x.d.nome),
    ['Petto di pollo'],
  );
  assert.equal(soldi(a, ora)!.totale, 5.8);
  const due = applica(a, J('petto di pollo', 5), m);
  assert.equal(due.rifatto, true);
  metti(due.righe);
  assert.equal(a.tutte('dispensa').length, 2);
  assert.deepEqual(
    inCasa(a, ora).map(x => x.d.nome),
    ['Petto di pollo'],
  );
  const s = soldi(a, ora)!;
  assert.equal(Math.round(s.totale * 100), 680);
  assert.equal(s.volte, 1);
  assert.equal(s.proteine[0].nome, 'Uova');
  metti(annulla(due));
  assert.equal(soldi(a, ora)!.totale, 5.8, 'annullare rimette lo scontrino di prima');
  assert.equal(soldi(new Archivio(), ora), null);
  const f = new Archivio();
  metteInCasa(f, 'i', 'Insalata', '2026-12-20');
  metteInCasa(f, 'p', 'Pasta', '2026-12-01');
  assert.deepEqual(
    inCasa(f, ora)
      .filter(x => x.presto)
      .map(x => x.id),
    ['i'],
    'solo il fresco va usato prima',
  );
});
test('dopo una pausa i soliti ci sono ancora, si trovano scrivendo, e ieri si finisce con un tocco', () => {
  const a = conPasti([
    ['2026-10-10', '20:10', [['pizza', 300]]],
    ['2026-10-11', '20:20', [['pizza', 300]]],
    ['2026-12-22', '13:00', [['pasta', 200]]],
  ]);
  assert.equal(soliti(a, 'cena', '2026-12-23')[0].r.d.voci[0].nome, 'pizza');
  assert.equal(oraSolita(a, 'cena'), '20:15');
  assert.deepEqual(
    cercaPasti(a, 'ho mangiato pizz').map(r => r.d.giorno),
    ['2026-10-11'],
    'lo stesso piatto una volta sola, l’ultimo',
  );
  assert.deepEqual(cercaPasti(a, 'pi'), []);
  assert.deepEqual(cercaPasti(a, 'pizza e birra'), [], 'se aggiungi altro ci pensa il modello');
  assert.deepEqual(buco(a, ora), { giorno: '2026-12-22', momento: 'cena' });
  a.accogli({ t: 'giorno', id: '2026-12-22', agg: 1, d: { completo: false } });
  assert.equal(buco(a, ora), null);
  assert.equal(buco(a, new Date(2026, 11, 25, 9)), null, 'un giorno vuoto non chiede niente');
});

// ---- cose che si ripetono, avanzi, tetti ----
const { avanzi, daSegnare, radiceRip } = await import('../nucleo/ripete.ts');
const { saltoPeso } = await import('../nucleo/corpo.ts');
test('si segna da solo nei giorni scelti: una volta, uguale su ogni dispositivo, e se lo togli non torna', () => {
  const a = new Archivio();
  a.accogli({
    t: 'ripete',
    id: 'x',
    agg: 1,
    d: { titolo: 'Moka', ora: '08:00', ml: 50, caffeina_mg: 95, giorni: [1, 2, 3, 4, 5], dal: '2026-12-23' },
  });
  const uno = daSegnare(a, ora);
  assert.deepEqual(
    uno.map(r => r.id),
    ['rip-x-2026-12-23'],
    'non prima di quando è cominciata',
  );
  assert.deepEqual(daSegnare(a, ora), uno);
  assert.equal(radiceRip(uno[0].id), 'x');
  uno.forEach(r => a.accogli(r));
  assert.equal(daSegnare(a, ora).length, 0);
  a.accogli({ ...uno[0], via: true, agg: ora.getTime() });
  assert.equal(daSegnare(a, ora).length, 0);
  assert.ok(!a.accogli(uno[0]), 'un altro dispositivo non la fa tornare');
  assert.deepEqual(daSegnare(a, new Date(2026, 11, 24, 7)).length, 0, 'non prima della sua ora');
  assert.deepEqual(
    daSegnare(a, new Date(2026, 11, 27, 12)).map(r => r.id),
    [],
    'sabato e domenica no',
  );
  assert.equal(daSegnare(a, new Date(2027, 0, 20, 12)).length, 2, 'dopo settimane solo ieri e oggi');
  const b = conPasti([['2026-12-23', '13:00', [['pasta', 200]]]]);
  b.accogli({ t: 'ripete', id: 'p', agg: 1, d: { ...b.tutte('pasto')[0].d, giorni: [2, 3], dal: '2026-12-01' } });
  assert.deepEqual(
    daSegnare(b, ora).map(r => r.id),
    ['rip-p-2026-12-22'],
    'quello segnato a mano non si ripete',
  );
  daSegnare(b, ora).forEach(r => b.accogli(r));
  assert.equal(buco(b, ora), null, 'un giorno fatto solo di cose automatiche non chiede niente');
  assert.equal(dieta(b, '2026-12-23').giorni.length, 1);
});
test('avanzi: a parole o dal pasto, spariscono dopo quattro giorni o se il pasto si toglie', () => {
  const a = new Archivio();
  const e = applica(
    a,
    leggi(
      {
        azioni: [
          {
            tipo: 'pasto',
            titolo: 'Pasta al forno',
            giorno: '2026-12-23',
            ora: '20:00',
            avanzano: 2,
            alimenti: [{ nome: 'pasta al forno', grammi: 300, per_100g: { energia_kcal: 180 } }],
          },
        ],
      },
      ora,
    ),
    { fonte: { tipo: 'api' }, seme: 's' },
  );
  e.righe.forEach(r => a.accogli(r));
  assert.deepEqual(
    avanzi(a, '2026-12-24').map(x => [x.d.titolo, x.d.porzioni, x.resta]),
    [['Pasta al forno', 2, 3]],
  );
  assert.equal(avanzi(a, '2026-12-27').length, 0);
  applica(a, leggi({ azioni: [{ tipo: 'correggi', id: e.pasti[0], avanzano: 1 }] }, ora), {
    fonte: { tipo: 'api' },
  }).righe.forEach(r => a.accogli(r));
  assert.equal(avanzi(a, '2026-12-24')[0].d.porzioni, 1);
  assert.equal(a.prendi('pasto', e.pasti[0])!.d.voci.length, 1);
  a.accogli({ ...a.prendi('pasto', e.pasti[0])!, via: true, agg: Date.now() + 9e5 });
  assert.equal(avanzi(a, '2026-12-24').length, 0);
});
test('i tetti si dicono solo se superati davvero e con abbastanza dati; un chilo in pochi giorni è acqua', () => {
  const fai = (sodio: number) => {
    const a = conPasti(
      ['2026-12-20', '2026-12-21', '2026-12-22'].flatMap(
        g =>
          [
            [g, '13:00', [['prosciutto crudo', 600]]],
            [g, '20:00', [['pane', 600]]],
          ] as [string, string, [string, number][]][],
      ),
    );
    for (const p of a.tutte('pasto'))
      a.accogli({
        ...p,
        agg: 2,
        d: {
          ...p.d,
          voci: p.d.voci.map(v => ({
            ...v,
            per100: { ...v.per100, sodio_mg: v.nome === 'pane' ? 10 : sodio, saturi_g: 1 },
          })),
        },
      });
    return dieta(a, '2026-12-23').troppo;
  };
  const t = fai(900);
  assert.deepEqual(
    t.map(x => x.k),
    ['sodio_mg'],
  );
  assert.equal(t[0].da[0], 'prosciutto');
  assert.deepEqual(fai(200), []);
  const p = new Archivio();
  p.accogli({ t: 'peso', id: '2026-12-21', agg: 1, d: { giorno: '2026-12-21', kg: 60 } });
  assert.match(saltoPeso(p, '2026-12-23', 61.4)!, /Più 1,4 kg.*acqua/);
  assert.equal(saltoPeso(p, '2026-12-23', 60.6), null);
  assert.equal(saltoPeso(p, '2026-12-30', 62), null);
});

// ---- chi sei, dispositivi, segnali ----
const { ALTROVE, allergieIn, consumoFormula, rifDi, senzaPiano } = await import('../nucleo/persona.ts');
const { grassoAOcchio, piano, ritmoDa } = await import('../nucleo/piano.ts');
const partenza = (p: Parameters<typeof piano>[0], kg: number, o: Date) => {
  const x = piano(p, kg, o);
  return x && { energia_kcal: x.energia, proteine_g: x.proteine };
};
const { doppioni, unisci } = await import('../nucleo/doppioni.ts');
const { ciSta, ritocchi, tolleranza } = await import('../nucleo/abitudini.ts');
const { giornoIn, leggiCsv, nomeDispositivo, nomeFonte } = await import('../nucleo/dispositivi.ts');
const { daMostrare, domandaSegnale, segnali } = await import('../nucleo/segnali.ts');
const { etichettaDa } = await import('../nucleo/etichetta.ts');
const { consumo, pesoLiscio } = await import('../nucleo/corpo.ts');
test('il fabbisogno di partenza: formula nota, mai sotto il riposo, niente conti per i minorenni', () => {
  const u = { sesso: 'm' as const, anno_nascita: 1996, altezza_cm: 175, attivita: 1.55, ritmo_kg: 0 };
  // DRI 2023, uomo, livello «poco attivo».
  assert.equal(Math.round(consumoFormula(u, 70, ora)!), Math.round(581.47 - 10.83 * 30 + 8.3 * 175 + 14.94 * 70));
  assert.deepEqual(partenza(u, 70, ora), { energia_kcal: 2750, proteine_g: 75 });
  assert.equal(partenza({ ...u, anno_nascita: 2012 }, 50, ora), null);
  assert.equal(partenza({ ...u, altezza_cm: undefined }, 70, ora), null);
  const giu = partenza({ sesso: 'f', anno_nascita: 1960, altezza_cm: 150, attivita: 1.4, ritmo_kg: -1 }, 48, ora)!;
  assert.ok(giu.energia_kcal >= 900 && giu.energia_kcal >= Math.floor((10 * 48 + 6.25 * 150 - 5 * 66 - 161) / 50) * 50);
  assert.equal(rifDi('ferro_mg', { sesso: 'f', anno_nascita: 1996 }), 18);
  assert.equal(rifDi('ferro_mg', { sesso: 'f', anno_nascita: 1960 }), 10);
  assert.equal(rifDi('ferro_mg', {}), 10);
});
test('le allergie: dal nome, dall’etichetta, e senza falsi allarmi comuni', () => {
  const p = { allergie: ['latte', 'guscio', 'arachidi'] };
  assert.deepEqual(allergieIn(p, 'Mozzarella di bufala'), ['latte']);
  assert.deepEqual(allergieIn(p, 'Pesto alla genovese'), ['frutta a guscio']);
  assert.deepEqual(allergieIn(p, 'burro di arachidi'), ['arachidi']);
  assert.deepEqual(allergieIn(p, 'latte di soia'), []);
  assert.deepEqual(allergieIn(p, 'noce moscata'), []);
  assert.deepEqual(allergieIn(p, 'Barretta', ['guscio']), ['frutta a guscio']);
  assert.deepEqual(allergieIn({}, 'latte'), []);
  const a = new Archivio();
  a.accogli({ t: 'profilo', id: 'io', agg: 1, d: { allergie: ['pesce'] } });
  assert.ok(
    escluso(
      a,
      SCAFFALE.find(x => x.id === 'sgombro')!,
    ),
  );
  assert.ok(
    !escluso(
      a,
      SCAFFALE.find(x => x.id === 'ceci')!,
    ),
  );
  const e = etichettaDa(
    {
      nome: 'Biscotti',
      marca: 'Marca',
      per_100g: { energia_kcal: 450, proteine_g: 7, fibra_g: null },
      porzione_g: 30,
      allergeni: ['glutine', 'boh'],
    },
    '123',
  );
  assert.equal(e.d.nome, 'Biscotti Marca');
  assert.deepEqual(e.d.allergeni, ['glutine']);
  assert.equal(e.d.per100.fibra_g, undefined);
  assert.throws(() => etichettaDa({ errore: 'sfocata' }, '1'), /sfocata/);
  assert.throws(() => etichettaDa({ nome: 'x', per_100g: {} }, '1'), /calorie/);
});
test('orologi: un file di qualunque app, la fonte col suo nome, e il battito a riposo quando non c’è', () => {
  const g = leggiCsv(
    'Date,Steps,Active Calories,Sleep Score,Sleep (hours),Resting Heart Rate\n2026-12-20,"8,432",310,82,7.5,58\n2026-12-21,500,,70,6:30,\n',
  )!;
  assert.deepEqual(g.days[0], {
    date: '2026-12-20',
    steps: 8432,
    calories_kcal: 310,
    resting_hr_bpm: 58,
    sleep: { total_minutes: 450 },
  });
  assert.equal((g.days[1].sleep as { total_minutes: number }).total_minutes, 390);
  const i = leggiCsv('Giorno;Passi;Sonno;Peso\n20/12/2026;4000;412;58,4\n20/12/2026;1000;;\n')!;
  assert.equal(i.days[0].steps, 5000);
  assert.deepEqual(i.pesi, [{ giorno: '2026-12-20', kg: 58.4 }]);
  assert.equal(leggiCsv('nome,cognome\na,b'), null);
  assert.equal(leggiCsv('ciao'), null);
  assert.equal(giornoIn('12/25/2026'), '2026-12-25');
  assert.equal(
    nomeDispositivo({ app: 'x', marca: 'Samsung', modello: 'Galaxy Watch6', cosa: [], ultimo: '' }),
    'Samsung Galaxy Watch6',
  );
  assert.equal(nomeDispositivo({ app: 'x', tipo: 'band', cosa: [], ultimo: '' }), 'band');
  assert.equal(nomeFonte({ app: 'com.sconosciuta', nome: 'Orologio Pinco' }), 'Orologio Pinco');
  const h = [null, 62, 55, 53, 54, 60, null, 80, 90, ...Array(15).fill(75)];
  const [r] = righeBand({ fonte: 'file', days: [{ date: '2026-12-20', steps: 5000, hr_hours: h }] });
  assert.equal(r.id, '2026-12-20~file');
  assert.equal(r.d.battito_riposo, 53);
  assert.equal(
    righeBand({
      days: [
        { date: '2026-12-20', steps: 5, hr_hours: h },
        { date: '2026-12-21', steps: 5, resting_hr_bpm: 60 },
      ],
    })[0].d.battito_riposo,
    undefined,
    'se l’orologio lo misura non si inventa',
  );
  const a = new Archivio();
  a.accogli(r);
  a.accogli({ t: 'band', id: '2026-12-20', agg: 1, d: { passi: 3000, sonno_min: 400 } });
  assert.deepEqual(
    [bandDi(a, '2026-12-20')!.passi, bandDi(a, '2026-12-20')!.sonno_min, bandDi(a, '2026-12-20')!.battito_riposo],
    [5000, 400, 53],
  );
});
test('i segnali: certi solo quando è un conto, incerti con i numeri e senza spiegazione, e letti una volta tacciono', () => {
  const pieno = (l: [string, number, number][], profilo = {}) => {
    const a = new Archivio();
    a.accogli({
      t: 'profilo',
      id: 'io',
      agg: 1,
      d: { energia_kcal: 2000, proteine_g: 100, ritmo_kg: 0, obiettivo_fisso: true, ...profilo },
    });
    l.forEach(([g, kcal, prot], i) => {
      for (const [o, m, q] of [
        ['13:00', 'pranzo', 0.3],
        ['20:00', 'cena', 0.7],
      ] as const)
        a.accogli({
          t: 'pasto',
          id: `${g}-${m}`,
          agg: 1,
          d: {
            giorno: g,
            ora: o,
            momento: m,
            titolo: m,
            voci: [
              {
                nome: 'riso',
                alimento: 'riso',
                grammi: 100,
                come: 'detta',
                per100: { energia_kcal: kcal * q, proteine_g: prot * q },
              },
            ],
            fonte: { tipo: 'mano' },
            creato: i,
          },
        });
    });
    return a;
  };
  const g = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
  const ids = (a: InstanceType<typeof Archivio>, q = new Date(2026, 11, 23, 10)) => segnali(a, q).map(s => s.id);
  assert.deepEqual(ids(new Archivio()), []);
  assert.deepEqual(
    ids(
      pieno([
        [g(20), 2000, 100],
        [g(21), 2000, 100],
      ]),
    ),
    [],
    'due giorni non bastano a dire niente',
  );
  const poco = pieno([
    [g(20), 1300, 60],
    [g(21), 1300, 60],
    [g(22), 1300, 60],
    [g(19), 1300, 60],
  ]);
  assert.ok(ids(poco).includes('sotto-tre'));
  assert.ok(ids(poco).includes('proteine-poche'));
  assert.ok(ids(poco).includes('proteine-insieme'));
  assert.ok(
    !ids(
      pieno(
        [
          [g(20), 1300, 60],
          [g(21), 1300, 60],
          [g(22), 1300, 60],
        ],
        { ritmo_kg: -0.3 },
      ),
    ).includes('sotto-tre'),
    'chi vuole scendere non viene spinto a mangiare',
  );
  const cambio = pieno([
    ...[1, 2, 3, 4, 5].map(n => [g(n), 2400, 100] as [string, number, number]),
    ...[18, 19, 20, 21, 22].map(n => [g(n), 1700, 100] as [string, number, number]),
  ]);
  const s = segnali(cambio, new Date(2026, 11, 23, 10)).find(x => x.id === 'cambio-kcal')!;
  assert.equal(s.certo, false);
  assert.match(s.fatti!, /2\.400.*1\.700/);
  assert.match(domandaSegnale(s), /non fingere|spiegazione più probabile/);
  assert.ok(
    segnali(cambio, new Date(2026, 11, 23, 10))
      .filter(x => !x.certo)
      .every(x => x.fatti && x.periodo),
  );
  cambio.accogli({ t: 'visto', id: 'cambio-kcal', agg: 1, d: { giorno: g(22) } });
  const tutti = segnali(cambio, new Date(2026, 11, 23, 10));
  assert.ok(!daMostrare(cambio, tutti, g(23)).some(x => x.id === 'cambio-kcal'));
  assert.ok(daMostrare(cambio, tutti, '2027-01-20').some(x => x.id === 'cambio-kcal'));
  const al = pieno([[g(22), 2000, 100]], { allergie: ['uova'] });
  const p = al.prendi('pasto', `${g(22)}-cena`)!;
  al.accogli({ ...p, agg: 2, d: { ...p.d, titolo: 'Frittata', voci: [{ ...p.d.voci[0], nome: 'frittata' }] } });
  assert.equal(segnali(al, new Date(2026, 11, 23, 10))[0].id, `allergia-${p.id}`);
});
test('il consumo dice quanto può sbagliare, e il peso liscio non insegue una pesata', () => {
  const a = conPasti(
    Array.from({ length: 28 }, (_, i) =>
      [
        ['13:00', 500],
        ['20:00', 500],
      ].map(([o, q]) => [`2026-12-${String(i + 1).padStart(2, '0')}`, o, [['riso', q]]]),
    ).flat() as [string, string, [string, number][]][],
  );
  [
    [1, 60],
    [8, 60.2],
    [15, 59.9],
    [22, 60.1],
    [28, 60],
  ].forEach(([g, kg]) => {
    const d = `2026-12-${String(g).padStart(2, '0')}`;
    a.accogli({ t: 'peso', id: d, agg: 1, d: { giorno: d, kg } });
  });
  const c = consumo(a, '2026-12-28');
  assert.ok(Math.abs(c.kcal! - 2000) < 60);
  a.accogli({ t: 'profilo', id: 'io', agg: 1, d: { sesso: 'm', anno_nascita: 1996, altezza_cm: 175, attivita: 1.9 } });
  const d = consumo(a, '2026-12-28');
  assert.ok(d.kcal! > c.kcal! && d.kcal! < 2200, 'con dati buoni la formula sposta poco');
  a.accogli({ t: 'peso', id: '2026-12-29', agg: 1, d: { giorno: '2026-12-29', kg: 62 } });
  assert.ok(pesoLiscio(a).at(-1)!.kg < 60.5);
  const s = new Archivio();
  for (let i = 0; i < 6; i++) {
    const g = `2026-11-${String(1 + i * 5).padStart(2, '0')}`;
    s.accogli({ t: 'peso', id: g, agg: 1, d: { giorno: g, kg: 72 - i * 0.4 } });
  }
  assert.ok(Math.abs(pesoLiscio(s).at(-1)!.kg - 70) < 0.25, 'una discesa regolare si segue senza ritardo');
});

// ---- meta di peso e valori mancanti ----
const { previsione } = await import('../nucleo/corpo.ts');
const { mancantiDi, stimeDa } = await import('../nucleo/etichetta.ts');
test('quando si arriva al peso voluto: una data con il suo intervallo, e nessuna promessa se il ritmo non ci va', () => {
  const con = (kg: number[], meta?: number) => {
    const a = new Archivio();
    a.accogli({ t: 'profilo', id: 'io', agg: 1, d: { peso_meta: meta } });
    kg.forEach((k, i) => {
      const g = `2026-12-${String(1 + i * 5).padStart(2, '0')}`;
      a.accogli({ t: 'peso', id: g, agg: 1, d: { giorno: g, kg: k } });
    });
    return previsione(a, '2026-12-21');
  };
  assert.equal(con([70, 69.8, 69.6], 68), null, 'tre pesate non bastano');
  const p = con([70, 69.7, 69.5, 69.2, 69], 68)!;
  assert.ok(p.quando! > '2027-01-01' && p.quando! < '2027-02-10', p.quando);
  assert.ok(p.presto! <= p.quando! && p.quando! <= p.tardi!);
  assert.equal(con([70, 69.7, 69.5, 69.2, 69], 72)!.quando, undefined, 'si va dall’altra parte');
  assert.equal(con([70, 70.1, 69.9, 70, 70], 65)!.quando, undefined, 'fermo');
  assert.equal(con([70, 69.7, 69.5, 69.2, 69])!.quando, undefined);
});
test('i valori che l’etichetta non dice: solo quelli chiesti, solo numeri possibili', () => {
  const m = mancantiDi({ energia_kcal: 450, proteine_g: 7, grassi_g: 20 });
  assert.ok(m.includes('calcio_mg') && !m.includes('proteine_g') && !m.includes('alcol_g'));
  assert.deepEqual(
    stimeDa({ calcio_mg: 60, proteine_g: 99, ferro_mg: null, fibra_g: 400, zinco_mg: '1.5', magnesio_mg: -2 }, [
      'calcio_mg',
      'ferro_mg',
      'fibra_g',
      'zinco_mg',
      'magnesio_mg',
    ]),
    { calcio_mg: 60, zinco_mg: 1.5 },
  );
});
test('il modello proposto a chi incolla la prima chiave: piccolo, che vede le foto, non sperimentale', async () => {
  const { modelloBuono } = await import('../nucleo/motori.ts');
  assert.equal(
    modelloBuono([
      'gemini-3-flash',
      'gemini-3-pro',
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash-preview-tts',
      'text-embedding-004',
    ]),
    'gemini-3.5-flash',
  );
  assert.equal(modelloBuono(['claude-opus-5-6', 'claude-haiku-5-5', 'claude-sonnet-5-6']), 'claude-haiku-5-5');
  assert.equal(modelloBuono(['boh', 'altro']), '');
});

// ---- il margine d'errore lo dà il modello ----
test('il margine d’errore sta nel JSON e non lo calcola l’app; cambia piatto, cambia margine', async () => {
  const { esporta } = await import('../nucleo/formato.ts');
  const { messaggioMargine, SISTEMA, promptEsterno } = await import('../nucleo/prompt.ts');
  const riso = { nome: 'riso', grammi: 200, per_100g: { energia_kcal: 130, proteine_g: 3 } };
  const uno = primo(JSON.stringify({ pasti: [{ titolo: 'Riso', kcal_min: 210, kcal_max: 340, alimenti: [riso] }] }));
  assert.deepEqual(uno.margine, { min: 210, max: 340 });
  assert.deepEqual(
    primo(JSON.stringify({ pasti: [{ titolo: 'R', margine_kcal: '210-340', alimenti: [riso] }] })).margine,
    uno.margine,
  );
  assert.equal(
    primo(JSON.stringify({ pasti: [{ titolo: 'R', alimenti: [riso] }] })).margine,
    undefined,
    'se manca non si inventa',
  );
  assert.equal(
    primo(JSON.stringify({ pasti: [{ titolo: 'R', kcal_min: 400, kcal_max: 100, alimenti: [riso] }] })).margine,
    undefined,
  );
  const a = new Archivio();
  const metti = (x: unknown) => {
    const e = applica(a, leggi(x, ora), { fonte: { tipo: 'json' } });
    e.righe.forEach(r => a.accogli(r));
    return e;
  };
  const id = metti({ pasti: [{ titolo: 'Riso', kcal_min: 210, kcal_max: 340, alimenti: [riso] }] }).pasti[0];
  const p = a.prendi('pasto', id)!.d;
  assert.deepEqual([esporta(p, p.voci).kcal_min, esporta(p, p.voci).kcal_max], [210, 340]);
  metti({ azioni: [{ tipo: 'correggi', id, alimenti: [{ ...riso, grammi: 100 }] }] });
  assert.equal(a.prendi('pasto', id)!.d.margine, undefined, 'il margine del piatto di prima non resta');
  for (const t of [SISTEMA, promptEsterno()])
    assert.match(
      t,
      /"alimenti":\[\{"nome":"pasta di semola, cotta","perche"[\s\S]*"kcal_min":300,"kcal_max":480[\s\S]*margine d'errore/,
    );
  assert.ok(!/BILANCIA/.test(promptEsterno()) && /BILANCIA/.test(promptEsterno(undefined, true)));

  // Sul consumo: vale solo se contiene il numero a cui si riferisce.
  const c = conPasti(
    Array.from({ length: 28 }, (_, i) =>
      [
        ['13:00', 500],
        ['20:00', 500],
      ].map(([o, q]) => [`2026-12-${String(i + 1).padStart(2, '0')}`, o, [['riso', q]]]),
    ).flat() as [string, string, [string, number][]][],
  );
  [1, 10, 20, 27].forEach(g => {
    const d = `2026-12-${String(g).padStart(2, '0')}`;
    c.accogli({ t: 'peso', id: d, agg: 1, d: { giorno: d, kg: 60 } });
  });
  const q = new Date(2026, 11, 28, 12);
  assert.match(messaggioMargine(c, q), /CONSUMO RICAVATO DAI DATI: 2000/);
  const prova = (min: number, max: number) =>
    applica(c, leggi({ ciba: 2, consumo: { min, max, perche: 'x' } }, q), { fonte: { tipo: 'api' }, adesso: q }).righe;
  assert.equal(prova(2100, 2500).length, 0);
  assert.deepEqual(
    prova(1700, 2400).map(r => [r.t, r.id]),
    [['margine', 'consumo']],
  );
});
test('un’etichetta letta porta anche quello che non c’è scritto, segnato come stimato', () => {
  const e = etichettaDa(
    {
      nome: 'Biscotti',
      per_100g: { energia_kcal: 450, proteine_g: 7, calcio_mg: 90, ferro_mg: null },
      stimati: ['calcio_mg', 'ferro_mg', 'proteine_g'],
    },
    '1',
  ).d;
  assert.deepEqual(e.stimati, ['calcio_mg'], 'le proteine sono di legge sull’etichetta: lette, non stimate');
  const a = new Archivio();
  applica(
    a,
    leggi(
      {
        pasti: [
          {
            titolo: 'B',
            alimenti: [
              {
                nome: 'biscotti x',
                grammi: 30,
                fonte: 'etichetta',
                per_100g: { energia_kcal: 450, calcio_mg: 90 },
                stimati: ['calcio_mg'],
              },
            ],
          },
        ],
      },
      ora,
    ),
    { fonte: { tipo: 'json' } },
  ).righe.forEach(r => a.accogli(r));
  assert.deepEqual(a.prendi('alimento', 'biscotti-x')!.d.stimati, ['calcio_mg']);
});
test('margine del giorno: somma quelli del modello, e chi non ce l’ha non lo allarga', () => {
  const v = (grammi: number, min?: number, max?: number) =>
    ({ nome: 'x', alimento: 'x', grammi, min, max, come: 'stimata', per100: { energia_kcal: 100 } }) as const;
  assert.deepEqual(fasciaPasto({ voci: [v(500)], margine: { min: 400, max: 700 } }), { min: 400, val: 500, max: 700 });
  assert.deepEqual(fasciaPasto({ voci: [v(200, 150, 300), v(100)] }), { min: 250, val: 300, max: 400 });
  assert.equal(fasciaPasto({ voci: [v(500)] }), null, 'nessuno l’ha stimato: non si inventa');
  assert.deepEqual(
    fasciaPasto({ voci: [v(500, 450, 600)], margine: { min: 600, max: 900 } }),
    { min: 450, val: 500, max: 600 },
    'un margine che non contiene il numero non vale',
  );
  assert.deepEqual(fasciaGiorno([{ voci: [v(500)], margine: { min: 400, max: 700 } }, { voci: [v(100)] }]), {
    min: 500,
    val: 600,
    max: 800,
  });
  assert.equal(fasciaGiorno([{ voci: [v(100)] }]), null);
});
test('acqua e caffeina col dito: al millilitro, senza toccare quello che sta nei pasti', () => {
  const a = new Archivio();
  const g = '2026-12-25';
  const va = (c: 'acqua' | 'caffe', meta: number, t: number) =>
    regolaBere(a, g, c, meta, '10:00', t).forEach(r => a.accogli(r));
  const quanti = () => a.tutte('sorso').length;
  va('acqua', 537, 1000);
  assert.equal(totaleBere(a, g, 'acqua').tot, 537);
  va('acqua', 612, 2000);
  assert.equal(quanti(), 1, 'due ritocchi di fila sono lo stesso sorso');
  va('acqua', 900, 2000 + 11 * 60_000);
  assert.equal(quanti(), 2);
  va('acqua', 600, 3000 + 11 * 60_000);
  assert.deepEqual([totaleBere(a, g, 'acqua').tot, quanti()], [600, 1], 'si accorciano gli ultimi');
  a.accogli({ t: 'sorso', id: 'e', agg: 5, d: { giorno: g, ora: '11:00', nome: 'Espresso', ml: 30, caffeina_mg: 60 } });
  assert.deepEqual(totaleBere(a, g, 'acqua'), { tot: 630, minimo: 30 }, 'il caffè è bevuto, ma non è acqua');
  va('acqua', 0, 4e6);
  assert.equal(totaleBere(a, g, 'acqua').tot, 30);
  va('caffe', 30, 5e6);
  assert.deepEqual(a.prendi('sorso', 'e')!.d.ml, 15);
  va('caffe', 71, 6e6);
  assert.equal(totaleBere(a, g, 'caffe').tot, 71);
});

test('il piano di partenza non dice cose stupide, per nessun corpo', () => {
  for (const sesso of ['m', 'f'] as const)
    for (const anno_nascita of [2006, 1990, 1955])
      for (const altezza_cm of [148, 165, 182, 200])
        for (const b of [17, 21, 27, 35, 45])
          for (const attivita of [1.4, 1.9])
            for (const k of [-0.0075, -0.003, 0, 0.0035])
              for (const grasso_pct of [undefined, sesso === 'm' ? 12 : 22, 40]) {
                const kg = Math.round(b * (altezza_cm / 100) ** 2);
                const u = {
                  sesso,
                  anno_nascita,
                  altezza_cm,
                  attivita,
                  grasso_pct,
                  grasso_misurato: !!grasso_pct,
                  ritmo_kg: ritmoDa(kg, k),
                };
                const x = piano(u, kg, ora)!;
                const chi = JSON.stringify({ ...u, kg, x });
                assert.ok(x.energia >= x.riposo - 25, `sotto il riposo: ${chi}`);
                assert.ok(x.energia >= x.consumo * 0.73, `taglio troppo grande: ${chi}`);
                assert.ok(x.energia <= x.consumo * 1.2, `troppo sopra: ${chi}`);
                if (b < 18.5) assert.ok(x.ritmo >= 0, `dimagrire da sottopeso: ${chi}`);
                assert.ok(x.proteine >= kg * 0.55 && x.proteine <= 230, `proteine: ${chi}`);
                assert.ok(x.carboidrati >= 80, `carboidrati: ${chi}`);
                const somma = x.proteine * 4 + x.grassi * 9 + x.carboidrati * 4 + x.fibra * 2;
                assert.ok(Math.abs(somma - x.energia) < 60, `i macro non fanno le calorie: ${chi}`);
              }
});
test('grasso, gravidanza, età e meta cambiano il piano come devono', () => {
  const u = { sesso: 'm' as const, anno_nascita: 1990, altezza_cm: 180, attivita: 1.55, ritmo_kg: 0 };
  // Il grasso conta solo se l'ha misurato qualcuno: quello di una bilancia di casa non cambia niente.
  const conGrasso = (g: number, m = true) => piano({ ...u, grasso_pct: g, grasso_misurato: m }, 85, ora)!;
  assert.ok(conGrasso(10).riposo > conGrasso(30).riposo);
  assert.equal(conGrasso(10).da, 'magra');
  assert.deepEqual(conGrasso(10, false), piano(u, 85, ora));
  assert.equal(conGrasso(1).da, 'corpo', 'un numero impossibile si ignora');
  assert.equal(piano({ ...u, sesso: 'f', gravidanza: true }, 65, ora), null);
  assert.equal(senzaPiano({ sesso: 'f', gravidanza: true }, ora), 'gravidanza');
  assert.equal(senzaPiano({ anno_nascita: 2012 }, ora), 'minore');
  const [a, b] = grassoAOcchio(u, 80, ora)!;
  assert.ok(a > 10 && b < 30);
  assert.equal(piano({ ...u, ritmo_kg: -0.4, peso_meta: 80 }, 88, ora)!.settimane, 20);
  assert.ok(piano({ ...u, ritmo_kg: -0.4, peso_meta: 50 }, 88, ora)!.freni.includes('meta-bassa'));
  assert.equal(
    piano({ ...u, ritmo_kg: -0.4, peso_meta: 95 }, 88, ora)!.settimane,
    undefined,
    'meta dalla parte sbagliata',
  );
});
test('obiettivi approfonditi: la giornata pezzo per pezzo, senza contare due volte le stesse ore', async () => {
  const { palDi, comeRiposo } = await import('../nucleo/persona.ts');
  const p = { sesso: 'f' as const, anno_nascita: 1996, altezza_cm: 170, livello: 'preciso' as const };
  const pal = (x: object) => Math.round(palDi({ ...p, ...x }) * 100) / 100;
  // L'impiegato della tabella FAO cammina un'ora e sta a 1,53; qui, con meno casa, poco sotto.
  assert.ok(pal({ lavoro: 'seduto' }) >= 1.45 && pal({ lavoro: 'seduto' }) <= 1.55);
  // Più passi, più sport e un lavoro più duro alzano sempre il numero, e la giornata resta di 24 ore.
  const su = [
    pal({ lavoro: 'seduto', passi_solito: 2000 }),
    pal({ lavoro: 'seduto', passi_solito: 10000 }),
    pal({ lavoro: 'seduto', passi_solito: 10000, sport: 'forza', sport_ore: 4 }),
    pal({ lavoro: 'seduto', passi_solito: 10000, sport: 'resistenza', sport_ore: 8 }),
    pal({ lavoro: 'fisico', lavoro_ore: 50, passi_solito: 10000 }),
  ];
  assert.deepEqual(
    su,
    [...su].sort((a, b) => a - b),
  );
  assert.ok(pal({ lavoro: 'fisico', lavoro_ore: 84, passi_solito: 40000, sport: 'resistenza', sport_ore: 30 }) <= 2.5);
  // Chi lavora in piedi quei passi li fa lavorando.
  assert.ok(pal({ lavoro: 'piedi', passi_solito: 12000 }) < pal({ lavoro: 'seduto', passi_solito: 12000 }) + 0.2);
  // In rapido le risposte approfondite, se ci sono, non contano.
  assert.equal(palDi({ ...p, livello: 'rapido', lavoro: 'fisico', attivita: 1.4 }), 1.4);
  assert.equal(comeRiposo({ ...p, sport: 'forza', sport_ore: 4 }, 60, ora), 'sport');
  assert.equal(comeRiposo({ ...p, anno_nascita: 1970, sport: 'forza', sport_ore: 4 }, 60, ora), 'corpo');
  assert.equal(piano({ ...p, lavoro: 'seduto', riposo_kcal: 1500 }, 60, ora)!.riposo, 1500);
  // Chi fa resistenza ha più carboidrati, chi fa pesi più proteine.
  const x = piano({ ...p, lavoro: 'seduto', sport: 'resistenza', sport_ore: 8 }, 60, ora)!;
  assert.ok((x.grassi * 9) / x.energia < 0.27);
  assert.ok(piano({ ...p, lavoro: 'seduto', sport: 'forza', sport_ore: 3 }, 60, ora)!.proteine >= 95);
});
test('dati improbabili, sottopeso e chi ha detto che contare gli fa male', async () => {
  const { daRicontrollare, energiaScelta, magrezza, ritmoSano } = await import('../nucleo/persona.ts');
  const { macro, macroDi } = await import('../nucleo/piano.ts');
  const { obiettivo } = await import('../nucleo/corpo.ts');
  const { giornoDi } = await import('../nucleo/calcoli.ts');
  const u = { sesso: 'f' as const, anno_nascita: 1998, altezza_cm: 170, attivita: 1.55, ritmo_kg: -0.3 };
  // 34 kg per 170 cm: si chiede se è giusto, e se lo è non si danno numeri, né per scendere né per salire.
  assert.equal(daRicontrollare(u, 34, ora), 'basso');
  assert.equal(daRicontrollare(u, 65, ora), null);
  assert.equal(daRicontrollare({ ...u, altezza_cm: 17 }, 65, ora), 'altezza');
  assert.equal(daRicontrollare(u, 200, ora), 'alto');
  assert.equal(daRicontrollare({ anno_nascita: 2014, altezza_cm: 145 }, 34, ora), null, 'a dodici anni è normale');
  assert.equal(magrezza(u, 34, ora), 'grave');
  assert.equal(piano(u, 34, ora), null);
  assert.equal(senzaPiano(u, ora, 34), 'grave');
  // Sottopeso non grave: un piano c'è, ma non per scendere. Il ritmo vecchio nel profilo non conta più.
  assert.equal(piano(u, 50, ora)!.ritmo, 0);
  assert.equal(ritmoSano(u, 50, ora), 0);
  assert.equal(ritmoSano(u, 65, ora), -0.3);
  // Resta il numero messo a mano, per esempio dal medico.
  assert.equal(energiaScelta({ ...u, energia_kcal: 1500 }, 34, ora), undefined);
  assert.equal(energiaScelta({ ...u, energia_kcal: 1500, obiettivo_fisso: true }, 34, ora), 1500);
  // Carboidrati e grassi: ci sono sempre, seguono l'energia, e un numero scritto a mano resta.
  assert.deepEqual(macro(2000, 100), { grassi: 65, carboidrati: 240, fibra: 28, saturi: 22 });
  assert.equal(macroDi({ proteine_g: 100, grassi_g: 80 }, 2000).carboidrati, 205);
  assert.equal(macroDi({ proteine_g: 100, carboidrati_g: 200 }, 2000).grassi, 85);
  assert.equal(macroDi({}, null).carboidrati, undefined);
  // Dopo due settimane di dati l'obiettivo non torna da solo a chi non deve averlo.
  const fa = (p: object, kg: (i: number) => number) => {
    const a = new Archivio();
    const metti = (t: string, id: string, d: object) => a.accogli({ t, id, agg: 1, d } as unknown as Riga);
    metti('profilo', 'io', { ...u, energia_kcal: 1700, proteine_g: 90, ...p });
    for (let i = 0; i < 20; i++) {
      const giorno = spostaGiorno(giornoDi(ora), -i);
      metti('giorno', giorno, { completo: true });
      metti('pasto', giorno, {
        giorno,
        ora: '13:00',
        momento: 'pranzo',
        titolo: 'x',
        voci: [{ nome: 'x', alimento: 'x', grammi: 100, come: 'stimata', per100: { energia_kcal: 1900 } }],
        fonte: { tipo: 'json' },
        creato: 1,
      });
      if (i % 4 === 0) metti('peso', giorno, { giorno, kg: kg(i) });
    }
    return a;
  };
  const g = giornoDi(ora);
  assert.ok(
    obiettivo(
      fa({}, () => 65),
      g,
      ora,
    ).adattato,
  );
  assert.equal(
    obiettivo(
      fa({}, () => 44),
      g,
      ora,
    ).energia,
    null,
  );
  const magra = obiettivo(
    fa({}, () => 50),
    g,
    ora,
  );
  assert.ok(magra.base! >= Math.round(magra.consumo.kcal! / 50) * 50, 'da sottopeso nessun taglio');
  // L'avviso sul peso: grave sempre, sottopeso solo se scende o vuole scendere, mai a chi è magro e stabile.
  const t = (p: object, kg: (i: number) => number) => riguardo(fa(p, kg), ora)?.tipo ?? null;
  assert.equal(
    t({ ritmo_kg: 0 }, () => 44),
    'peso',
  );
  assert.equal(
    t({ ritmo_kg: 0 }, () => 52),
    null,
  );
  assert.equal(
    t({}, () => 52),
    'peso',
  );
  assert.equal(
    t({ ritmo_kg: 0 }, i => 51 + i * 0.2),
    'peso',
  );
  assert.equal(
    t({}, () => 65),
    null,
  );
});
test('difetti trovati dalla revisione del 25 dicembre', async () => {
  const { numero, trovaJson } = await import('../nucleo/json.ts');
  const { stimeDa } = await import('../nucleo/etichetta.ts');
  const { promptEsterno, SISTEMA, messaggio } = await import('../nucleo/prompt.ts');
  const { chiediApi, modelloBuono } = await import('../nucleo/motori.ts');
  const { alimentiUsati, somma } = await import('../nucleo/calcoli.ts');
  const { spesaParole } = await import('../nucleo/spesa.ts');
  // Quantità scritte in modi diversi.
  assert.deepEqual(
    ['0.125', '1.250', '1.250,5', '12.500', '-12 g', '1,5'].map(x => numero(x)?.v ?? null),
    [0.125, 1250, 1250.5, 12500, null, 1.5],
  );
  const g = (q: unknown) =>
    primo(
      JSON.stringify({
        pasti: [{ titolo: 'x', alimenti: [{ nome: 'riso', grammi: q, per_100g: { energia_kcal: 1 } }] }],
      }),
    ).voci[0].grammi;
  assert.deepEqual([g('1,5 kg'), g('33 cl'), g('200 g'), g('150-200')], [1500, 330, 200, 175]);
  assert.deepEqual(stimeDa({ vitamina_c_mg: false, ferro_mg: 2 }, ['vitamina_c_mg', 'ferro_mg']), { ferro_mg: 2 });
  // Un allergene dichiarato non sparisce per il nome, e «senza lattosio» è ancora latte.
  assert.deepEqual(allergieIn({ allergie: ['latte'] }, 'Latte senza lattosio', ['latte']), ['latte']);
  assert.deepEqual(allergieIn({ allergie: ['latte'] }, 'Latte senza lattosio'), ['latte']);
  assert.deepEqual(allergieIn({ allergie: ['glutine'] }, 'Pane senza glutine'), []);
  // Gli esempi nelle istruzioni devono tornare: il totale sta dentro il suo margine.
  const es = leggi(trovaJson(promptEsterno().split('```json\n')[1].split('\n```')[0])).azioni[0];
  assert.ok(es.tipo === 'pasto');
  const tot = somma(es.pasto.voci.map(v => ({ ...v, alimento: '' }))).valori.energia_kcal!;
  assert.ok(tot >= es.pasto.margine!.min && tot <= es.pasto.margine!.max);
  assert.ok(!SISTEMA.includes('Pasta al tonno'));
  // Una risposta tagliata non diventa mezzo pasto.
  const http = (c: object) => async () => ({ stato: 200, testo: JSON.stringify(c) });
  const r = { sistema: '', testo: '', immagini: [] };
  await assert.rejects(
    chiediApi(
      { fornitore: 'x', base: 'b', modello: 'm' },
      '',
      r,
      http({ choices: [{ finish_reason: 'length', message: { content: '{"pasti":[' } }] }),
    ),
    /interrotta/,
  );
  await assert.rejects(
    chiediApi(
      { fornitore: 'anthropic', base: 'b', modello: 'm' },
      '',
      r,
      http({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{' }] }),
    ),
    /interrotta/,
  );
  assert.equal(modelloBuono(['demo-2.9-mini', 'demo-2.10-mini']), 'demo-2.10-mini');
  // Sei copie della stessa stima non sono sei pesate: la porzione solita viene da quella detta.
  const a = new Archivio();
  const metti = (t: string, id: string, d: object) => a.accogli({ t, id, agg: 1, d } as unknown as Riga);
  metti('alimento', 'riso', { nome: 'riso', per100: { energia_kcal: 150 }, fonte: 'stima' });
  const pasto = (giorno: string, grammi: number, come: string, tipo: string) =>
    metti('pasto', giorno, {
      giorno,
      ora: '13:00',
      momento: 'pranzo',
      titolo: 'riso',
      voci: [{ nome: 'riso', alimento: 'riso', grammi, come, per100: { energia_kcal: 150, fibra_g: 10 } }],
      fonte: { tipo },
      creato: 1,
    });
  pasto('2026-12-01', 180, 'stimata', 'api');
  for (let i = 2; i < 7; i++) pasto(`2026-12-0${i}`, 180, 'stimata', 'ripetuto');
  assert.equal(alimentiUsati(a)[0].porzione, 180);
  pasto('2026-12-08', 100, 'detta', 'api');
  assert.deepEqual([alimentiUsati(a)[0].porzione, alimentiUsati(a)[0].volte], [100, 7]);
  // Le medie di un periodo si fanno sui giorni completi: qui ce n'è uno solo, da 10 g di fibra.
  metti('giorno', '2026-12-08', { completo: true });
  const m = messaggio(a, {
    testo: '',
    giornoMostrato: '2026-12-08',
    periodo: { da: '2026-12-01', a: '2026-12-08' },
    adesso: ora,
  });
  assert.match(m, /MEDIE DEI 1 GIORNI COMPLETI: .*Fibra 10 di/);
  // Una scheda corretta da te vale anche quando il pasto arriva incollato da una chat.
  metti('alimento', 'yogurt', { nome: 'yogurt', per100: { energia_kcal: 80 }, fonte: 'corretta' });
  const l = leggi({
    pasti: [
      { titolo: 'y', alimenti: [{ id: 'yogurt', nome: 'yogurt', grammi: 100, per_100g: { energia_kcal: 110 } }] },
    ],
  });
  const e = applica(a, l, { fonte: { tipo: 'json' } }).righe.find(x => x.t === 'pasto')!;
  assert.equal((e.d as { voci: { per100: { energia_kcal: number } }[] }).voci[0].per100.energia_kcal, 80);
  // Il margine di una proposta resta.
  const q = applica(
    a,
    leggi({
      risposta: 'ok',
      proposte: [{ titolo: 'p', kcal_min: 80, kcal_max: 160, alimenti: [{ nome: 'yogurt', grammi: 100 }] }],
    }),
    { fonte: { tipo: 'api' } },
  );
  assert.deepEqual((q.righe.find(x => x.t === 'nota')!.d as { proposte: { margine: object }[] }).proposte[0].margine, {
    min: 80,
    max: 160,
  });
  // Spesa fatta e nessun pasto: quello che c'è in casa si sa già.
  const b = new Archivio();
  b.accogli({
    t: 'dispensa',
    id: 'p',
    agg: 1,
    d: { nome: 'Pane', giorno: giornoOggi(ora), ora: '10:00', grammi: 500, dura: 4 },
  } as Riga);
  assert.match(spesaParole(b, ora), /in casa.*pane/);
});
const giornoOggi = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
test('per stimare un pasto parte solo quello che serve, per una domanda tutto', async () => {
  const { messaggio } = await import('../nucleo/prompt.ts');
  const a = new Archivio();
  const metti = (t: string, id: string, d: object) => a.accogli({ t, id, agg: 1, d } as unknown as Riga);
  metti('profilo', 'io', {
    sesso: 'f',
    anno_nascita: 1998,
    altezza_cm: 168,
    energia_kcal: 1900,
    proteine_g: 90,
    allergie: ['latte'],
  });
  metti('peso', '2026-12-20', { giorno: '2026-12-20', kg: 61.3 });
  metti('ricordo', '1', { testo: 'Beve il caffè amaro' });
  metti('ricordo', '2', { testo: 'La sua ciotola tiene 300 ml' });
  metti('band', '2026-12-23', { passi: 9123 });
  for (let i = 0; i < 60; i++)
    metti('alimento', `cibo${i}`, { nome: `campione ${i}`, per100: { energia_kcal: 100 }, fonte: 'stima' });
  metti('alimento', 'uova', { nome: 'eggs, boiled', per100: { energia_kcal: 150 }, fonte: 'stima' });
  metti('alimento', 'mela', { nome: 'mele rosse', per100: { energia_kcal: 52 }, fonte: 'stima' });
  const m = (testo: string, foto = false) =>
    messaggio(a, { testo, giornoMostrato: giornoOggi(ora), oraFoto: foto ? [null] : [], adesso: ora });
  const pasto = m('una mela e un caffè');
  assert.match(pasto, /mele rosse/);
  assert.match(pasto, /caffè amaro/);
  for (const no of [/campione/, /61\.3/, /9123/, /1900/, /ciotola/, /PERSONA/, /TOTALE/])
    assert.doesNotMatch(pasto, no);
  for (const domanda of [
    'che mi conviene mangiare stasera',
    'quanto mi manca',
    'what should I eat',
    'was soll ich essen',
    'qué me falta',
    'conseil pour ce soir',
    'e se mangiassi una pizza?',
  ])
    assert.match(m(domanda), /61\.3 kg/, domanda);
  assert.match(m('one egg'), /eggs, boiled/);
  // Un pasto non passa per una domanda.
  for (const x of [
    'pasta al tonno e una mela',
    'two eggs and toast',
    'huevos con pan',
    'Brot mit Käse',
    'pain et fromage',
    'riso con pollo, senza olio',
  ])
    assert.doesNotMatch(m(x), /PERSONA/, x);
  // Una foto può essere un menù.
  assert.match(m('', true), /ALLERGIE[^\n]*latte/);
  assert.doesNotMatch(m('', true), /61\.3/);
});
test('la tabella non scambia salato e senza sale', async () => {
  const { apriTabella, verifica } = await import('../nucleo/tabella.ts');
  const { readFileSync } = await import('node:fs');
  const t = apriTabella(JSON.parse(readFileSync(new URL('../nucleo/tabella.json', import.meta.url), 'utf8')));
  const b = verifica(
    t,
    {
      nome: 'Burro, senza sale',
      fonte: 'stima',
      per100: { energia_kcal: 738, grassi_g: 80, proteine_g: 0.6, carboidrati_g: 0.7, sodio_mg: 15 },
    },
    'Butter, 80% fat, unsalted',
  );
  assert.ok((b.per100.sodio_mg ?? 0) < 100, JSON.stringify(b));
  // Ogni voce col suo nome esatto, anche con le calorie un po' diverse, non deve finire sulla gemella col sale opposto.
  for (const f of [0.95, 1.05])
    for (const v of t.voci.filter(x => /salted/i.test(x.nome) && x.per100.energia_kcal)) {
      const x = verifica(
        t,
        { nome: 'x', fonte: 'stima', per100: { ...v.per100, energia_kcal: v.per100.energia_kcal! * f } },
        v.nome,
      );
      if (x.tabella) assert.equal(/unsalted/i.test(x.tabella.nome), /unsalted/i.test(v.nome), v.nome);
    }
});
test('doppioni: si riconoscono, cotto e crudo restano due, e unire non cambia i pasti', () => {
  const a = new Archivio();
  const al = (id: string, nome: string, energia_kcal: number, x = {}) =>
    a.accogli({
      t: 'alimento',
      id,
      agg: 1,
      d: { nome, per100: { energia_kcal, proteine_g: 5 }, fonte: 'stima', ...x },
    });
  al('mela', 'Mela', 52);
  al('pasta-cotta', 'Pasta cotta', 158);
  al('pasta-cruda', 'Pasta cruda', 353);
  al('riso-basmati-cotto', 'Riso basmati cotto', 130);
  al('cotto-basmati-riso', 'Riso cotto, basmati', 128, { fonte: 'etichetta' });
  al('cola-a', 'Cola', 42, { codice: '1' });
  al('cola-b', 'Cola ', 40, { codice: '2' });
  const e = applica(
    a,
    leggi({ pasti: [{ titolo: 'M', alimenti: [{ nome: 'Mele', grammi: 100, per_100g: { energia_kcal: 54 } }] }] }, ora),
    { fonte: { tipo: 'json' } },
  );
  e.righe.forEach(r => a.accogli(r));
  assert.equal(a.prendi('pasto', e.pasti[0])!.d.voci[0].alimento, 'mela');
  a.accogli({
    t: 'pasto',
    id: 'p',
    agg: 1,
    d: {
      giorno: '2026-12-23',
      ora: '13:00',
      momento: 'pranzo',
      titolo: 'R',
      creato: 1,
      fonte: { tipo: 'mano' },
      voci: [
        {
          nome: 'Riso basmati cotto',
          alimento: 'riso-basmati-cotto',
          grammi: 200,
          come: 'detta',
          per100: { energia_kcal: 130 },
        },
      ],
    },
  });
  const d = doppioni(a);
  assert.deepEqual(
    d.map(x => [x.tieni, x.via]),
    [['cotto-basmati-riso', 'riso-basmati-cotto']],
  );
  unisci(a, d).forEach(r => a.accogli(r));
  const v = a.prendi('pasto', 'p')!.d.voci[0];
  assert.deepEqual([v.alimento, v.grammi, v.per100.energia_kcal], ['cotto-basmati-riso', 200, 130]);
  assert.equal(doppioni(a).length, 0);
});
test('che cosa ci sta a cena, e i promemoria che seguono le abitudini', () => {
  const a = new Archivio();
  a.accogli({ t: 'profilo', id: 'io', agg: 1, d: { energia_kcal: 2000, proteine_g: 100, allergie: ['pesce'] } });
  const pasto = (
    giorno: string,
    ora: string,
    momento: 'colazione' | 'pranzo' | 'cena',
    titolo: string,
    kcal: number,
    prot = 30,
  ) =>
    a.accogli({
      t: 'pasto',
      id: `${giorno}-${momento}`,
      agg: 1,
      d: {
        giorno,
        ora,
        momento,
        titolo,
        creato: 1,
        fonte: { tipo: 'mano' },
        voci: [
          {
            nome: titolo,
            alimento: titolo,
            grammi: 100,
            come: 'detta',
            per100: { energia_kcal: kcal, proteine_g: prot },
          },
        ],
      },
    });
  const sera = new Date(2026, 11, 23, 19, 30);
  assert.equal(ciSta(a, sera), null, 'giornata vuota: non si sa niente');
  for (let i = 1; i <= 12; i++) {
    const g = `2026-12-${String(23 - i).padStart(2, '0')}`;
    pasto(g, '14:10', 'pranzo', i % 2 ? 'Riso e ceci' : 'Pasta al sugo', 700);
    pasto(g, '20:00', 'cena', ['Frittata e pane', 'Tonno e patate', 'Pizza'][i % 3], [690, 700, 1300][i % 3]);
  }
  assert.equal(ciSta(a, sera), null, 'senza il pranzo di oggi non si può dire quanto resta');
  pasto('2026-12-23', '13:30', 'pranzo', 'Insalatona', 1280);
  const c = ciSta(a, sera)!;
  assert.deepEqual([c.momento, c.kcal, c.proteine], ['cena', 720, 70]);
  assert.ok(c.tuoi.some(x => x.r.d.titolo === 'Frittata e pane'));
  assert.ok(!c.tuoi.some(x => /Tonno|Pizza/.test(x.r.d.titolo)), 'niente allergie, niente fuori misura');
  const l = [
    { k: 'colazione' as const, ora: '08:30', si: true },
    { k: 'pranzo' as const, ora: '13:30', si: true },
    { k: 'cena' as const, ora: '20:30', si: true },
  ];
  assert.deepEqual(ritocchi(a, l, sera), [{ k: 'colazione' }, { k: 'pranzo', ora: '14:30', solita: '14:10' }]);
  pasto('2026-12-23', '13:30', 'pranzo', 'Insalatona', 1650);
  assert.equal(ciSta(a, sera), null, 'resta poco: non si invita a mangiare meno del solito');
  pasto('2026-12-23', '20:00', 'cena', 'Uova', 300);
  assert.equal(ciSta(a, sera), null, 'la cena c’è già');
});

test('il margine a mano: segue la quantità, si regola agli estremi, e sulla linea sparisce', () => {
  const v = (grammi: number, min?: number, max?: number) => ({
    nome: 'x',
    alimento: 'x',
    grammi,
    ...(min != null ? { min, max } : {}),
    come: 'stimata' as const,
    per100: { energia_kcal: 100 },
  });
  const q = (x: { grammi: number; min?: number; max?: number }) => [x.grammi, x.min, x.max];
  assert.deepEqual(q(conGrammi(v(200, 150, 300), 100)), [100, 75, 150]);
  assert.deepEqual(q(conGrammi(v(200), 100)), [100, undefined, undefined]);
  assert.deepEqual(q(conEstremo(v(200, 150, 300), 'max', 260)), [200, 150, 260]);
  assert.deepEqual(
    q(conEstremo(v(200, 150, 300), 'max', 90)),
    [200, 150, 200],
    'non passa dall’altra parte della linea',
  );
  assert.deepEqual(
    q(conEstremo(v(200, 150, 200), 'min', 230)),
    [200, undefined, undefined],
    'tutti e due sulla linea: niente margine',
  );
  assert.deepEqual(q(conEstremo(v(200), 'min', 160)), [200, 160, 200], 'si può anche aggiungere');
  const p = [v(200, 150, 300), v(100)];
  assert.deepEqual(margineDopo({ min: 240, max: 380 }, p, [conGrammi(p[0], 100), p[1]]), { min: 165, max: 230 });
  assert.deepEqual(margineDopo({ min: 240, max: 380 }, p, [conEstremo(p[0], 'max', 220), p[1]]), {
    min: 240,
    max: 300,
  });
  assert.equal(margineDopo({ min: 240, max: 380 }, p, [v(200), v(100)]), undefined);
  assert.deepEqual(
    margineDopo({ min: 80, max: 130 }, [v(100)], [v(200)]),
    { min: 160, max: 260 },
    'solo quello del pasto: in proporzione',
  );
  assert.equal(fasciaPasto({ voci: [v(300)], margine: { min: 300, max: 300 } }), null, 'il modello è certo');
});

test('il dito prende l’estremo, la linea, o quello che resta', async () => {
  const { manoPer } = await import('../web/src/tre-mani.ts');
  const p = { min: 100, val: 200, max: 300 };
  const m = (x: number, q = p) => manoPer(x, q, 400, 400);
  assert.deepEqual(
    [90, 100, 130, 170, 200, 230, 270, 300, 320].map(x => m(x)),
    ['min', 'min', 'min', 'val', 'val', 'val', 'max', 'max', 'max'],
  );
  assert.equal(m(20), 'val', 'lontano da tutto si muove la stima');
  const stretto = { min: 194, val: 200, max: 206 };
  assert.deepEqual(
    [180, 200, 220].map(x => m(x, stretto)),
    ['min', 'val', 'max'],
    'anche un margine stretto si prende',
  );
  assert.equal(m(205, { min: 200, val: 200, max: 200 }), 'val');
  assert.equal(m(215, { min: 100, val: 200, max: 200 }), 'max', 'un estremo finito sulla linea si può ritirare fuori');
});
test('margine del pasto tirato a mano: certo resta certo, finché non si rimette', () => {
  const v = (grammi: number, min?: number, max?: number) => ({
    nome: 'x',
    alimento: 'x',
    grammi,
    ...(min != null ? { min, max } : {}),
    come: 'stimata' as const,
    per100: { energia_kcal: 100 },
  });
  const f = { min: 150, val: 200, max: 300 };
  assert.deepEqual(pastoConEstremo(f, 'max', 260), { min: 150, max: 260 });
  assert.deepEqual(pastoConEstremo(f, 'max', 90), { min: 150, max: 200 });
  const certo = pastoConEstremo({ ...f, max: 200 }, 'min', 400);
  assert.deepEqual(certo, { min: 200, max: 200 });
  assert.equal(fasciaPasto({ voci: [v(200, 150, 300)], margine: certo }), null);
  assert.deepEqual(margineDopo(certo, [v(200, 150, 300)], [v(100, 75, 150)]), { min: 100, max: 100 });
  assert.equal(margineDopo(certo, [v(200, 150, 300)], [v(200, 100, 300)]), undefined);
});

test('la lista della spesa: reparti, niente doppioni, dal carrello a casa, e lo scontrino che la svuota', async () => {
  const L = await import('../nucleo/lista.ts');
  const a = new Archivio();
  const metti = (l: Riga[]) => l.forEach(r => a.accogli(r));
  metti(
    L.aggiungiALista(
      a,
      [
        { nome: 'Pane' },
        { nome: 'Latte' },
        { nome: 'Banane', grammi: 600 },
        { nome: 'Ceci in scatola' },
        { nome: 'Pollo' },
      ],
      1000,
    ),
  );
  assert.deepEqual(
    L.lista(a).reparti.map(r => [r.k, r.righe.length]),
    [
      ['orto', 1],
      ['dispensa', 2],
      ['carne', 1],
      ['frigo', 1],
    ],
  );
  assert.equal(L.aggiungiALista(a, [{ nome: 'latte' }], 2000).length, 0, 'il latte c’è già');
  assert.match(L.listaDaCopiare(a), /Frutta e verdura\n- Banane, 600 g/);
  for (const id of ['pane', 'latte'])
    metti([{ ...a.prendi('lista', id)!, agg: 3000, d: { ...a.prendi('lista', id)!.d, preso: true } }]);
  let k = 0;
  metti(L.dalCarrello(a, () => `c${k++}`, '2026-12-23', '18:00', 4000));
  assert.deepEqual(
    a
      .tutte('dispensa')
      .map(r => r.d.nome)
      .sort(),
    ['Latte', 'Pane'],
  );
  assert.equal(L.lista(a).tutte.length, 3);
  metti(L.giaComprate(a, ['petto di pollo', 'banane'], 5000));
  assert.deepEqual(
    L.lista(a).tutte.map(r => r.d.nome),
    ['Ceci in scatola'],
  );
  metti(L.aggiungiALista(a, [{ nome: 'Pane' }], 10));
  assert.ok(a.prendi('lista', 'pane'), 'una cosa comprata si può rimettere in lista');
});
test('forse è finito: solo quello che compra più volte e non risulta in casa', async () => {
  const L = await import('../nucleo/lista.ts');
  const a = new Archivio();
  const c = (id: string, nome: string, giorno: string, dura = 5) =>
    a.accogli({ t: 'dispensa', id, agg: 1, d: { nome, giorno, ora: '18:00', dura, grammi: 1000 } });
  c('1', 'Latte', '2026-12-01');
  c('2', 'Latte intero', '2026-12-10');
  c('3', 'Riso', '2026-12-01', 60);
  c('4', 'Riso', '2026-12-22', 60);
  c('5', 'Salmone', '2026-12-05');
  const q = new Date(2026, 11, 23, 12);
  assert.deepEqual(
    L.daRicomprare(a, q).map(x => x.nome),
    ['Latte intero'],
  );
  L.aggiungiALista(a, [{ nome: 'Latte' }], 9).forEach(r => a.accogli(r));
  assert.deepEqual(L.daRicomprare(a, q), []);
});
test('allergie e gruppi con nomi in un’altra lingua: basta il nome italiano generico', () => {
  const a = new Archivio();
  a.accogli({
    t: 'alimento',
    id: 'pb',
    agg: 1,
    d: { nome: 'Crunchy PB', it: 'burro di arachidi', per100: {}, fonte: 'json' },
  });
  assert.deepEqual(allergieIn({ allergie: ['arachidi', 'latte'] }, 'crunchy pb'), ['arachidi']);
  const p = primo(
    '{"pasti":[{"titolo":"Lunch","alimenti":[{"nome":"Grilled chicken","it":"petto di pollo","grammi":150,"per_100g":{"energia_kcal":165}}]}]}',
  );
  assert.equal(p.voci[0].it, 'petto di pollo');
});
test('le allergie in inglese, spagnolo, tedesco e francese, senza i falsi più comuni', () => {
  const si: [string, string[]][] = [
    ['arachidi', ['peanut butter', 'cacahuetes', 'erdnussbutter', 'beurre de cacahuète']],
    ['latte', ['cheddar cheese', 'queso', 'käsebrot', 'fromage', 'butter']],
    ['glutine', ['white bread', 'pan integral', 'vollkornbrot', 'pain complet']],
    ['guscio', ['walnuts', 'almendras', 'haselnüsse', 'noix']],
    ['crostacei', ['shrimp', 'gambas', 'garnelen', 'crevettes']],
    ['uova', ['scrambled eggs', 'huevos', 'rührei', 'œufs']],
  ];
  for (const [k, l] of si) for (const n of l) assert.ok(ALTROVE[k].test(n), `${k}: ${n}`);
  for (const [k, n] of [
    ['latte', 'peanut butter'],
    ['guscio', 'nutmeg'],
    ['guscio', 'doughnut'],
    ['latte', 'butternut squash'],
    ['uova', 'bœuf bourguignon'],
    ['latte', 'beurre de cacahuète'],
  ])
    assert.ok(!ALTROVE[k].test(n), `falso allarme ${k}: ${n}`);
});

test('dal rapporto sui bug: date impossibili, fusi orari, unità attaccate, movimento da un file', () => {
  const q = (x: object) => {
    const p = primo(
      JSON.stringify({
        pasti: [{ titolo: 'x', ...x, alimenti: [{ nome: 'riso', grammi: 100, per_100g: { energia_kcal: 100 } }] }],
      }),
    );
    return `${p.giorno} ${p.ora}`;
  };
  assert.equal(q({ giorno: '31/02/2026' }).slice(0, 10), '2026-12-23', 'un giorno che non esiste vale come non detto');
  assert.equal(q({ giorno: '28/02/2026' }).slice(0, 10), '2026-02-28');
  const notte = new Date(2026, 11, 23, 0, 30);
  assert.equal(q({ quando: notte.toISOString() }), '2026-12-23 00:30', 'vicino a mezzanotte cambia anche il giorno');
  const t = new Date('2026-12-22T21:30:00Z');
  const qui = `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:30`;
  assert.equal(q({ quando: '2026-12-22T21:30:00Z' }), qui, 'un istante si porta all’ora di qui');
  assert.equal(q({ quando: '2026-12-22T20:15:00' }), '2026-12-22 20:15', 'senza fuso è già l’ora di qui');
  const ml = (quantita: string) =>
    (leggi({ bere: [{ nome: 'acqua', quantita }] }, ora).azioni[0] as { ml?: number }).ml;
  assert.deepEqual(
    ['0,5L', '1l', '50cl', '0,5 l', '1 litro', '500ml', '33 cl'].map(ml),
    [500, 1000, 500, 500, 1000, 500, 330],
  );
  for (const k of ['energia', 'calorie', 'kcal'])
    assert.equal(
      (leggi({ azioni: [{ tipo: 'obiettivo', [k]: 2000 }] }, ora).azioni[0] as {
        valori?: { energia_kcal?: number };
      } & Record<string, unknown>) &&
        JSON.stringify(leggi({ azioni: [{ tipo: 'obiettivo', [k]: 2000 }] }, ora)).includes('2000'),
      true,
    );
  assert.equal(giornoIn('31/02/2026'), null);
  assert.deepEqual(
    righeBand({
      days: [
        { date: '2026-13-01', steps: 5 },
        { date: '2026-02-31', steps: 5 },
      ],
      fonte: 'file',
    }),
    [],
  );
});

test('troppo poco o tantissimo per tanti giorni: si dice, ma nel dubbio si tace', () => {
  const io = { sesso: 'f', altezza_cm: 165, anno_nascita: new Date().getFullYear() - 25, attivita: 1.4 };
  const oggi = '2026-12-23';
  // riposo 1314 a 57 kg: «poco» è sotto 1183. Consumo 1840: «tanto» è sopra 2944.
  const fa = (
    kcal: (number | null)[],
    o: { kg?: number; p?: object; margine?: [number, number]; detto?: boolean; oggiDetto?: boolean } = {},
  ) => {
    const a = new Archivio();
    const metti = (t: string, id: string, d: unknown) =>
      a.righe.set(`${t}/${id}`, { t, id, agg: 1, d } as unknown as Riga);
    metti('profilo', 'io', { ...io, ...o.p });
    if (o.kg !== 0) metti('peso', '2026-11-20', { giorno: '2026-11-20', kg: o.kg ?? 57 });
    kcal.forEach((k, i) => {
      if (k == null) return;
      const giorno = spostaGiorno(oggi, -i);
      for (const [momento, ora_] of [
        ['pranzo', '13:00'],
        ['cena', '20:00'],
      ])
        metti('pasto', `${giorno}-${momento}`, {
          giorno,
          ora: ora_,
          momento,
          titolo: 'x',
          voci: [{ nome: 'x', alimento: 'x', grammi: 100, come: 'stimata', per100: { energia_kcal: k / 2 } }],
          ...(o.margine ? { margine: { min: (k * o.margine[0]) / 2, max: (k * o.margine[1]) / 2 } } : {}),
          fonte: { tipo: 'json' },
          creato: 1,
        });
      if (o.detto !== false && (i || o.oggiDetto !== false)) metti('giorno', giorno, { completo: true });
    });
    return a;
  };
  const tipo = (a: Archivio) => riguardo(a, ora)?.tipo ?? null;
  assert.equal(tipo(fa([900, 900, 900, 900])), 'poco');
  assert.equal(tipo(fa([900, 900, 900])), null);
  assert.equal(tipo(fa([1300, 1300, 1300, 1300, 1300, 1300, 1300])), null);
  // Il margine è a favore di chi mangia, e oggi conta solo se è stato chiuso.
  assert.equal(tipo(fa([1000, 1000, 1000, 1000, 1000], { margine: [0.8, 1.3] })), null);
  assert.equal(tipo(fa([900, 900, 900, 900], { oggiDetto: false })), null);
  // Sottopeso: bastano tre giorni. Peso alto: una dieta da 1500 non fa scattare niente.
  assert.equal(tipo(fa([900, 900, 900], { kg: 48 })), 'poco');
  assert.equal(tipo(fa([1500, 1500, 1500, 1500, 1500, 1500, 1500], { kg: 120 })), null);
  // Minorenne e gravidanza, dove le formule tacciono: l'avviso c'è lo stesso. Senza dati sul corpo, solo sotto 800.
  assert.equal(tipo(fa([900, 900, 900, 900], { p: { anno_nascita: new Date().getFullYear() - 15 } })), 'poco');
  assert.equal(tipo(fa([900, 900, 900, 900], { p: { gravidanza: true } })), 'poco');
  assert.equal(tipo(fa([900, 900, 900, 900], { kg: 0 })), null);
  assert.equal(tipo(fa([700, 700, 700, 700], { kg: 0 })), 'poco');
  // Tantissimo: quattro giorni in una settimana di feste no, sparsi in un mese sì.
  const N = 1900,
    T = 3300;
  assert.equal(tipo(fa([T, T, T, T, N, N])), null);
  assert.equal(tipo(fa([T, N, N, N, N, N, N, N, T, N, N, N, N, N, N, T, N, N, N, N, N, N, T])), 'tanto');
  assert.equal(tipo(fa([900, T, 900, T, 900, T])), 'onde');
  // Giorni supposti completi: lo si dice, così chi ha dimenticato qualcosa la segna.
  assert.equal(riguardo(fa([null, 900, 900, 900, 900], { detto: false }), ora)?.supposti, true);
  // Letto: tace due settimane. «Non è il mio caso»: due mesi.
  const visto = (id: string, giorno: string) => {
    const a = fa([900, 900, 900, 900]);
    a.righe.set(`visto/${id}`, { t: 'visto', id, agg: 1, d: { giorno } } as unknown as Riga);
    return daDire(a, ora)?.tipo ?? null;
  };
  assert.equal(visto('riguardo-poco', '2026-12-15'), null);
  assert.equal(visto('riguardo-poco', '2026-12-09'), 'poco');
  assert.equal(visto('riguardo-no', '2026-11-10'), null);
  assert.deepEqual(
    [paeseDi(['it-IT', 'en']), paeseDi(['en-US']), paeseDi(['en']), paeseDi(['pt-BR']), paeseDi(['de'])],
    ['IT', 'US', null, null, 'DE'],
  );
});

test('periodi: settimane, mesi e anni si dividono senza perdere né ripetere giorni', async () => {
  const { periodo, sposta } = await import('../nucleo/periodo.ts');
  for (const g of ['2026-12-26', '2027-01-01', '2028-02-29', '2026-03-29', '2026-10-25'])
    for (const v of ['settimana', 'mese', 'trimestre', 'anno'] as const) {
      const p = periodo(v, g);
      assert.ok(p.da <= g && g <= p.a, `${v} ${g}`);
      assert.equal(new Set(p.giorni).size, p.giorni.length);
      assert.equal(
        p.secchi.reduce((s, x) => s + x.j - x.i, 0),
        p.giorni.length,
      );
      p.secchi.forEach(s => assert.deepEqual([p.giorni[s.i], p.giorni[s.j - 1]], [s.da, s.a]));
      // Il periodo prima finisce dove questo comincia, senza buchi.
      const prima = periodo(v, sposta(v, g, -1));
      assert.equal(spostaGiorno(prima.a, 1), p.da, `${v} ${g}`);
    }
  assert.equal(periodo('trimestre', '2026-12-26').secchi.length, 13);
  assert.equal(periodo('anno', '2026-12-26').secchi.length, 12);
});
test('medie di gruppo: i giorni a metà non contano, il conto confronta gli stessi giorni', async () => {
  const { conto, finesettimana, raggruppa } = await import('../nucleo/periodo.ts');
  const s = [{ da: '', a: '', i: 0, j: 4 }];
  assert.deepEqual(raggruppa([2000, 500, null, 2200], s, [false, true, false, false]), [{ v: 2100, n: 2, poco: true }]);
  assert.equal(raggruppa([30, null, 45, null], s, undefined, true)[0].v, 75);
  const a = new Archivio();
  const metti = (t: string, id: string, d: object) => a.accogli({ t, id, agg: 1, d } as never);
  metti('profilo', 'io', { energia_kcal: 2000, proteine_g: 100, obiettivo_fisso: true });
  const pasto = (giorno: string, momento: string, kcal: number) =>
    metti('pasto', giorno + momento, {
      giorno,
      ora: momento === 'pranzo' ? '13:00' : '20:00',
      momento,
      titolo: 'x',
      creato: 1,
      fonte: { tipo: 'json' },
      voci: [
        { nome: 'x', alimento: 'x', grammi: 100, come: 'detta', per100: { energia_kcal: kcal, proteine_g: kcal / 20 } },
      ],
    });
  pasto('2026-12-07', 'pranzo', 1000);
  pasto('2026-12-07', 'cena', 1200);
  pasto('2026-12-08', 'pranzo', 700); // a metà: fuori da tutt'e due le parti
  const c = conto(a, ['2026-12-07', '2026-12-08', '2026-12-09']);
  assert.equal(c.giorni, 1);
  assert.deepEqual([c.voci[0].tot, c.voci[0].rif], [2200, 2000]);
  assert.deepEqual([c.voci[1].tot, c.voci[1].rif], [110, 100]);
  const sett = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
  assert.deepEqual(finesettimana(sett, [2000, 2200, 2600, 2800], [false, false, false, false]), {
    fine: 2700,
    feriali: 2100,
  });
});

test('il prompt della spesa parla di spesa: consumi, acquisti e casa, senza menù; la risposta diventa una lista', () => {
  assert.match(promptSpesa(new Archivio(), { giorni: 3 }, 'chat', ora), /spesa per i prossimi 3 giorni/);
  const a = conPasti(
    Array.from({ length: 90 }, (_, i) => {
      const g = new Date(Date.UTC(2026, 11, 23 - i)).toISOString().slice(0, 10);
      return [
        [
          g,
          '13:00',
          [
            ['pasta di semola, cotta', 230],
            [`verdura ${i % 40}`, 100],
          ],
        ],
        [
          g,
          '20:00',
          [
            ['petto di pollo', 180],
            ['patate', 200],
          ],
        ],
      ] as [string, string, [string, number][]][];
    }).flat(),
  );
  a.accogli({ t: 'ricordo', id: 'r', agg: 1, d: { testo: 'Non ha il forno' } });
  metteInCasa(a, 'l1', 'Latte', '2026-12-10', { prezzo: 1.35, negozio: 'Lidl' });
  metteInCasa(a, 'l2', 'Latte', '2026-12-02', { prezzo: 1.3 });
  metteInCasa(a, 'r', 'Riso', '2026-12-22', { grammi: 1000 });
  const t = promptSpesa(a, { giorni: 5, testo: 'per due, 40 €' }, 'chat', ora);
  for (const q of [
    /per due, 40 €/,
    /Non ha il forno/,
    /pasta di semola: 700 g/,
    /latte, 2 volte, l'ultima 13 giorni fa, 1\.35 €/,
    /in casa: riso/,
    /finiti: latte/,
    /Lidl/,
  ])
    assert.match(t, q);
  assert.doesNotMatch(t, /kcal|pranzo:|cena:/i);
  assert.ok(t.length < 7000, `${t.length}`);
  assert.equal(
    piatti(a, '2026-12-23').reduce((s, x) => s + x.volte, 0),
    180,
  );
  // La chat risponde a parole e col blocco in fondo.
  const x = leggi(
    trovaJson(
      'Ecco.\n```json\n{"ciba":2,"da_comprare":[{"nome":"ceci in scatola","grammi":480,"prezzo":1.6,"perche":"durano"},"limoni"],"nota":"ok"}\n```',
    ),
    ora,
  );
  assert.deepEqual(x.azioni, [
    {
      tipo: 'da_comprare',
      cose: [{ nome: 'Ceci in scatola', grammi: 480, perche: 'durano', prezzo: 1.6 }, { nome: 'Limoni' }],
      nota: 'ok',
    },
  ]);
  assert.deepEqual(applica(a, x, { fonte: { tipo: 'json' } }).righe, [], 'non è ancora comprato né mangiato');
});
test('i margini di ogni nutriente li dà il JSON, e seguono quello che si tocca', async () => {
  const { marginiCon, marginiDopo } = await import('../nucleo/margine.ts');
  const l = leggi(
    {
      pasti: [
        {
          titolo: 'Spinaci',
          kcal_min: 40,
          kcal_max: 60,
          margini: { ferro_mg: [2, 9], vitamina_c_mg: { min: 5, max: 40 }, fibra_g: '4-7', zinco_mg: [3] },
          alimenti: [
            {
              nome: 'spinaci, cotti',
              grammi: 200,
              per_100g: { energia_kcal: 25, ferro_mg: 2, vitamina_c_mg: 10, fibra_g: 2.5, proteine_g: 3 },
            },
          ],
        },
      ],
    },
    ora,
  );
  const p = (applica(new Archivio(), l, { fonte: { tipo: 'json' } }).righe.find(r => r.t === 'pasto') as Riga<'pasto'>)
    .d;
  assert.deepEqual(
    [p.margini!.ferro_mg, p.margini!.vitamina_c_mg, p.margini!.fibra_g],
    [
      [2, 9],
      [5, 40],
      [4, 7],
    ],
  );
  assert.deepEqual(fasciaDi(p, 'ferro_mg'), { min: 2, val: 4, max: 9 });
  assert.equal(fasciaGiorno([p, p], 'ferro_mg')!.max, 18);
  // Mezza porzione, metà margine. Pasto certo a mano, tutto certo.
  assert.deepEqual(marginiDopo(p.margini, p.voci, [{ ...p.voci[0], grammi: 100 }])!.ferro_mg, [1, 4.5]);
  const certo = marginiCon(p.margini, p.voci, fasciaPasto(p)!, { min: 50, max: 50 });
  assert.equal(fasciaDi({ ...p, margine: { min: 50, max: 50 }, margini: certo }, 'ferro_mg'), null);
  // Il prompt lo chiede, e quello che esce si può rimettere dentro.
  const { promptEsterno, SISTEMA } = await import('../nucleo/prompt.ts');
  for (const t of [promptEsterno(), SISTEMA]) assert.match(t, /"margini":\{"proteine_g":\[/);
  const { esporta } = await import('../nucleo/formato.ts');
  assert.deepEqual(
    (leggi({ pasti: [esporta(p, p.voci)] }, ora).azioni[0] as { pasto: { margini: object } }).pasto.margini,
    p.margini,
  );
});
test('il margine passa ai macronutrienti dagli alimenti incerti: se il dubbio è l’olio ballano i grassi, non le proteine', () => {
  const v = (nome: string, grammi: number, per100: object, min?: number, max?: number) =>
    ({ nome, alimento: nome, grammi, min, max, come: 'stimata', per100 }) as const;
  const pollo = v('pollo', 200, { energia_kcal: 150, proteine_g: 30, grassi_g: 3 }, 150, 260);
  const olio = v('olio', 10, { energia_kcal: 900, proteine_g: 0, grassi_g: 100 }, 0, 20);
  assert.deepEqual(fasciaDi({ voci: [pollo] }, 'proteine_g'), { min: 45, val: 60, max: 78 });
  const o = { voci: [{ ...pollo, min: undefined, max: undefined }, olio] };
  assert.deepEqual(fasciaDi(o, 'proteine_g'), { min: 60, val: 60, max: 60 });
  assert.deepEqual(fasciaDi(o, 'grassi_g'), { min: 6, val: 16, max: 26 });
  // Il pasto più stretto della somma stringe anche i macro; più largo, li allarga; certo, li rende certi.
  assert.deepEqual(fasciaDi({ voci: [pollo], margine: { min: 262.5, max: 345 } }, 'proteine_g'), {
    min: 52.5,
    val: 60,
    max: 69,
  });
  assert.deepEqual(
    fasciaDi({ voci: [{ ...pollo, min: undefined, max: undefined }], margine: { min: 240, max: 360 } }, 'proteine_g'),
    { min: 48, val: 60, max: 72 },
  );
  assert.equal(fasciaDi({ voci: [pollo], margine: { min: 300, max: 300 } }, 'proteine_g'), null);
  assert.equal(fasciaGiorno([{ voci: [pollo] }, { voci: [pollo] }], 'proteine_g')!.max, 156);
});
test('i dati per un’IA: chi sei, medie già fatte sui giorni completi e margini', () => {
  const a = conPasti([
    ['2026-12-22', '13:00', [['pane', 200]]],
    ['2026-12-22', '20:00', [['uova', 200]]],
    ['2026-12-23', '13:00', [['pane', 100]]],
  ]);
  a.accogli({
    t: 'profilo',
    id: 'io',
    agg: 1,
    d: { sesso: 'f', altezza_cm: 165, anno_nascita: 1996, sport: 'forza', sport_ore: 3, allergie: [] },
  });
  a.accogli({ t: 'ricordo', id: 'g', agg: 1, d: { testo: 'Ha un ginocchio operato' } });
  const x = JSON.parse(datiPerAnalisi(a, 7, '2026-12-23').split('```json')[1].split('```')[0]);
  assert.deepEqual(x.persona, {
    sesso: 'donna',
    eta: 30,
    altezza_cm: 165,
    sport: 'forza',
    ore_di_sport_a_settimana: 3,
    da_sapere: ['Ha un ginocchio operato'],
  });
  assert.equal(x.settimane.length, 1);
  assert.deepEqual(
    [x.settimane[0].giorni_con_pasti, x.settimane[0].giorni_completi, x.settimane[0].media_al_giorno.energia_kcal],
    [2, 1, 800],
  );
});

test('gravidanza e allergie arrivano al modello che dà consigli', async () => {
  const { messaggio } = await import('../nucleo/prompt.ts');
  const a = conPasti([
    ['2026-12-22', '13:00', [['pane', 200]]],
    ['2026-12-22', '20:00', [['uova', 200]]],
  ]);
  a.accogli({ t: 'profilo', id: 'io', agg: 1, d: { gravidanza: true, allergie: ['uova'] } });
  const t = promptSpesa(a, { giorni: 5 }, 'chat', ora);
  assert.match(t, /Sono incinta o allatto/);
  assert.match(t, /Allergie: uova/);
  const c = { testo: 'Che cosa mangio stasera?', giornoMostrato: '2026-12-23', adesso: ora };
  assert.match(messaggio(a, c), /incinta o in allattamento/);
  assert.match(messaggio(a, { ...c, testo: '', oraFoto: [null] }), /È incinta o allatta/);
});

test('le allergie scritte a mano avvisano e arrivano al modello', async () => {
  const { allergieIn, nomiAllergie } = await import('../nucleo/persona.ts');
  const p = { allergie: ['latte'], allergie_mie: ['Fragole', 'Sedano rapa', 'kiwi'] };
  assert.deepEqual(nomiAllergie(p), ['latte', 'Fragole', 'Sedano rapa', 'kiwi']);
  assert.deepEqual(allergieIn(p, 'Fragola, fresca'), ['fragole']);
  assert.deepEqual(allergieIn(p, 'Yogurt alle fragole'), ['latte', 'fragole']);
  assert.deepEqual(allergieIn(p, 'Sedano'), [], 'sedano rapa è un’altra cosa');
  assert.deepEqual(allergieIn(p, 'Kiwi'), ['kiwi']);
  assert.deepEqual(allergieIn({ allergie_mie: ['strawberries'] }, 'strawberry jam'), ['strawberries']);
  assert.deepEqual(allergieIn(p, 'Pane'), []);
  const a = new Archivio();
  a.accogli({ t: 'profilo', id: 'io', agg: 1, d: p });
  assert.match(promptSpesa(a, { giorni: 3 }, 'chat', ora), /Allergie: latte, Fragole, Sedano rapa, kiwi/);
});

test('che cosa ci sta segue l’obiettivo: chi dimagrisce non sfora, chi cresce non resta scarso', async () => {
  const { famiglia } = await import('../nucleo/spesa.ts');
  const sera = new Date(2026, 11, 23, 19, 30);
  const con = (ritmo_kg: number, energia_kcal: number) => {
    const a = new Archivio();
    a.accogli({
      t: 'profilo',
      id: 'io',
      agg: 1,
      d: { energia_kcal, proteine_g: 100, ritmo_kg, obiettivo_fisso: true, livello: 'manuale' },
    });
    const pasto = (giorno: string, ora: string, momento: 'pranzo' | 'cena', titolo: string, kcal: number) =>
      a.accogli({
        t: 'pasto',
        id: `${giorno}-${momento}`,
        agg: 1,
        d: {
          giorno,
          ora,
          momento,
          titolo,
          creato: 1,
          fonte: { tipo: 'mano' },
          voci: [
            {
              nome: titolo,
              alimento: titolo,
              grammi: 100,
              come: 'detta',
              per100: { energia_kcal: kcal, proteine_g: 30 },
            },
          ],
        },
      });
    [600, 700, 800, 900, 1000].forEach((k, i) => pasto(`2026-12-1${i}`, '20:00', 'cena', `Piatto ${k}`, k));
    pasto('2026-12-23', '13:30', 'pranzo', 'Pranzo di oggi', energia_kcal - 800);
    const c = ciSta(a, sera)!;
    assert.equal(c.kcal, 800);
    return c.tuoi.map(x => x.kcal);
  };
  assert.ok(con(-0.5, 1800).length && con(-0.5, 1800).every(k => k <= 840));
  assert.ok(con(0.25, 2800).length && con(0.25, 2800).every(k => k >= 720));
  assert.ok(con(0, 2200).every(k => k >= 640 && k <= 960));
  assert.deepEqual(tolleranza(), [0.2, 0.2]);
  // In inglese l'aggettivo viene prima: pane e pasta integrali non sono la stessa cosa.
  assert.notEqual(famiglia('Wholemeal bread'), famiglia('Wholemeal pasta'));
  assert.equal(famiglia('Pane integrale'), 'pane');
});

test('ogni paese ha almeno un contatto da mostrare', () => {
  const c = JSON.parse(readFileSync(join(import.meta.dirname, '../nucleo/contatti.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  const paesi = Object.values(c).flatMap(x => (x && typeof x === 'object' ? Object.values(x as object) : []));
  const voci = [...Object.values(c), ...paesi].filter(x => x && typeof x === 'object' && 'chi' in x) as {
    chi: unknown[];
  }[];
  assert.ok(voci.length >= 6);
  assert.ok(voci.every(x => x.chi.length > 0));
});
