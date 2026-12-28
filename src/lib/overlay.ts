/** Despertador tocando ou modo cabeceira aberto: nada pode aparecer por cima deles. */
/** Vídeo tocando: a tela de descanso não pode cobrir. */
export const videoOnScreen = () => document.querySelector('iframe[src^="https://www.youtube.com/"]') !== null;

export const alarmOnScreen = () => document.querySelector("dialog.ring[open], dialog.night[open]") !== null;
