/** La pagina che si apre inquadrando il QR dal telefono: installa l'app e la collega, senza digitare niente. La chiave sta dopo il #, quindi non viaggia. */
export const paginaCollega = (
  apk: boolean,
) => `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Collega Ciba</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#2340D9;color:#fff;font:17px/1.5 system-ui,sans-serif;display:grid;align-content:center;padding:28px}h1{font-size:44px;line-height:1.05;margin:0 0 12px}p{margin:0 0 28px;max-width:34ch;opacity:.88}a{display:block;text-align:center;text-decoration:none;font-weight:700;border-radius:18px;padding:18px;margin-top:12px}.a{background:#FFD23F;color:#141A3C}.b{border:2px solid #ffffff66;color:#fff}</style>
<h1>Collega Ciba</h1><p>${apk ? 'Se l’app è già installata tocca «Collega». Altrimenti installala prima e poi torna qui.' : 'Tocca «Collega» per allineare i dati da questo telefono.'}</p>
<a class="a" id="c" href="#">Collega</a>${apk ? '<a class="b" href="/ciba.apk">Installa l’app</a>' : ''}
<script>document.getElementById('c').href='ciba://collega'+location.hash.replace('#','?')</script></html>`;
