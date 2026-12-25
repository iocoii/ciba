// Ciba aperta da un link, senza server dietro: i dati stanno nel browser e i pasti li stima una chat, con copia e incolla.
// Con #esempio si apre un diario inventato, in un archivio a parte che si rifà a ogni apertura.
export const soloWeb = import.meta.env.VITE_SOLO_WEB === '1';
/** Le chiamate ai provider partono da questo dispositivo, senza un computer in mezzo. */
export const diretto = soloWeb || !!window.Nativo;
export const esempio = soloWeb && location.hash === '#esempio';

export function vaiA(dove: '' | 'esempio') {
  history.replaceState(null, '', dove ? `#${dove}` : location.pathname + location.search);
  location.reload();
}
/** Dopo la prima visita si apre anche senza rete. */
export function tieniSenzaRete() {
  if (soloWeb && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {});
}
