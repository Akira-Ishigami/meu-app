"use client";

import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clock, embedUrl, kindLabel, songUrl, type Song } from "@/lib/music";
import { closePlayer, playSong, setPlaying, usePlayer } from "@/lib/player";
import { clipSong } from "@/lib/youtube";
import { flushSeen, markSeen, resumeAt, savePosition, seenVideo } from "@/lib/youtube-history";
import { watchFrame, whereIs, type YTPlayer } from "@/lib/youtube-player";
import { ClipRow } from "./clip-row";

/** Canto da tela: o de baixo à direita deixa livre o botão de atalhos do celular. */
const CORNERS = {
  "baixo-esquerda": "left-3 bottom-[calc(4.5rem+var(--alert)+env(safe-area-inset-bottom))] md:left-60 md:bottom-4",
  "baixo-direita": "right-3 bottom-[calc(8.25rem+var(--alert)+env(safe-area-inset-bottom))] md:bottom-4",
  "cima-direita": "right-3 top-[calc(4.25rem+env(safe-area-inset-top))]",
  "cima-esquerda": "left-3 top-[calc(4.25rem+env(safe-area-inset-top))] md:left-60",
} as const;
type Corner = keyof typeof CORNERS;
const ORDER = Object.keys(CORNERS) as Corner[];

const ICON = {
  mini: "M5 9l7 7 7-7", large: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7", close: "M6 6l12 12M18 6L6 18", out: "M14 5h5v5M19 5l-8 8M11 6H5v13h13v-6",
};
const Glyph = ({ icon }: { icon: keyof typeof ICON }) => <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[icon]} /></svg>;
const BUTTON = "press grid size-10 shrink-0 place-items-center rounded-full text-soft hover:text-ink";

/**
 * Vídeo do YouTube: tela de assistir, com a fila ao lado ou embaixo, ou janelinha que flutua num canto.
 * Só as classes mudam entre um e outro. Se a moldura saísse do lugar na página, o vídeo recomeçaria.
 */
export function VideoPlayer({ video }: { video: Song }) {
  const path = usePathname();
  const [mini, setMini] = useState(false);
  const [corner, setCorner] = useState<Corner>(() => (innerWidth < 768 ? "baixo-esquerda" : "baixo-direita"));
  const [seen, setSeen] = useState({ path, video });
  const { playing } = usePlayer();
  // Lido uma vez só: se o endereço da moldura mudasse, o vídeo recomeçaria.
  const [start] = useState(() => (video.kind === "video" ? resumeAt(seenVideo(video.media_id), video.resume) : 0));
  const [resumed, setResumed] = useState({ id: video.media_id, at: start });
  const current = useRef(video.media_id);
  const noted = useRef("");
  const frame = useRef<HTMLIFrameElement>(null);
  const player = useRef<YTPlayer>(null);
  const box = useRef<HTMLElement>(null);
  const grab = useRef<{ x: number; y: number; moved: boolean }>(null);

  // Trocou de tela com o vídeo tocando: ele sai da frente sozinho.
  // Escolheu um vídeo na lista: ele abre grande.
  if (seen.path !== path || seen.video !== video) { setSeen({ path, video }); setMini(seen.path !== path); }

  // A fila anda sozinha: o que toca agora pode não ser o vídeo escolhido.
  const clips = [video.clip ?? { id: video.media_id, title: video.title, note: "", cover: `https://i.ytimg.com/vi/${video.media_id}/mqdefault.jpg` }, ...(video.queue ?? [])];
  const at = Math.max(clips.findIndex((c) => c.id === playing), 0);
  const now = clips[at];

  const onVideo = useEffectEvent((id: string) => {
    if (current.current !== id) {
      current.current = id;
      const at = clips.some((c) => c.id === id) ? resumeAt(seenVideo(id)) : 0;
      if (at) player.current?.seekTo(at, true);
      setResumed({ id, at });
    }
    setPlaying(id);
  });
  function savePlace() {
    const place = player.current && whereIs(player.current);
    const clip = place && video.kind === "video" && clips.find((c) => c.id === place.id);
    // Nos primeiros segundos ainda vale a posição guardada. Parado aqui, não apaga o avanço feito em outro aparelho.
    if (!clip || place.position < 5 || noted.current === `${place.id} ${place.position}`) return;
    noted.current = `${place.id} ${place.position}`;
    savePosition(clip, place.position, place.length);
  }
  const note = useEffectEvent(savePlace);
  useEffect(() => {
    const timer = setInterval(() => note(), 5000);
    const leave = () => { if (document.visibilityState === "hidden") { note(); flushSeen(); } };
    document.addEventListener("visibilitychange", leave);
    addEventListener("pagehide", flushSeen);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", leave); removeEventListener("pagehide", flushSeen); flushSeen(); };
  }, []);
  useEffect(() => {
    // O vídeo cobre a tela ou flutua: nunca empurra o resto.
    document.documentElement.style.setProperty("--dock", "0rem");
    return watchFrame(frame.current!, (p) => { player.current = p; }, (id) => onVideo(id), () => { note(); flushSeen(); });
  }, []);
  useEffect(() => {
    if (mini) return;
    const main = document.querySelector("main");
    if (main) main.inert = true;
    document.documentElement.dataset.watching = "";
    // O gesto de voltar minimiza, sem sair da tela.
    if (!history.state?.video) history.pushState({ ...history.state, video: true }, "");
    const back = (e: PopStateEvent) => { if (!e.state?.video) setMini(true); };
    addEventListener("popstate", back);
    return () => {
      removeEventListener("popstate", back);
      if (main) main.inert = false;
      delete document.documentElement.dataset.watching;
    };
  }, [mini]);
  const minimize = () => (history.state?.video ? history.back() : setMini(true));
  function close() {
    savePlace();
    if (!mini && history.state?.video) history.back();
    closePlayer();
  }

  // Da playlist aberta por link não se sabe o nome de cada vídeo: ela fica fora do histórico.
  const seenNow = useEffectEvent(() => { if (video.kind === "video") markSeen(now, clips.slice(at + 1)); });
  useEffect(() => seenNow(), [now.id]);
  function jump(to: number) {
    savePlace();
    const place = player.current?.getPlaylist()?.indexOf(clips[to].id) ?? -1;
    if (place >= 0) player.current!.playVideoAt(place);
    else playSong(clipSong(clips, to), false);
    box.current?.scrollTo({ top: 0 });
  }

  const shift = (x: number, y: number) => { if (box.current) box.current.style.transform = x || y ? `translate(${x}px, ${y}px)` : ""; };
  function down(event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    grab.current = { x: event.clientX, y: event.clientY, moved: false };
  }
  function move(event: PointerEvent) {
    const start = grab.current;
    if (!start) return;
    const [x, y] = [event.clientX - start.x, event.clientY - start.y];
    if (Math.hypot(x, y) > 8) start.moved = true;
    if (start.moved) shift(x, y);
  }
  function drop() {
    const start = grab.current;
    grab.current = null;
    if (!start || !box.current) return;
    if (start.moved) {
      const r = box.current.getBoundingClientRect();
      setCorner(`${r.top + r.height / 2 < innerHeight / 2 ? "cima" : "baixo"}-${r.left + r.width / 2 < innerWidth / 2 ? "esquerda" : "direita"}`);
    } else setCorner((c) => ORDER[(ORDER.indexOf(c) + 1) % ORDER.length]);
    shift(0, 0);
  }
  function keys(event: KeyboardEvent) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    setCorner((c) => ORDER[(ORDER.indexOf(c) + 1) % ORDER.length]);
  }

  const large = !mini;
  return (
    <section ref={box} aria-label="Vídeo tocando" data-mini={mini} data-side={mini ? corner.split("-")[1] : undefined}
      className={mini ? `fixed z-15 h-60.5 w-60 overflow-hidden rounded-xl border border-line bg-raised shadow-xl shadow-black/60 xl:h-auto xl:w-92 ${CORNERS[corner]}`
        : "watch fixed inset-x-0 top-0 bottom-[calc(3.8125rem+env(safe-area-inset-bottom))] z-15 overflow-y-auto overscroll-contain bg-ground pb-[calc(1.5rem+var(--alert))] md:bottom-0 md:left-56 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-x-6 lg:px-6 xl:grid-cols-[minmax(0,1fr)_24rem]"}>
      <div className={large ? "sticky top-0 z-1 bg-ground pt-[env(safe-area-inset-top)] lg:static" : ""}>
        <div className={`flex items-center ${mini ? "h-10" : "h-12 justify-end px-1 lg:px-0"}`}>
          {mini ? (
            <button type="button" aria-label="Mudar o vídeo de canto" onPointerDown={down} onPointerMove={move} onPointerUp={drop} onPointerCancel={() => { grab.current = null; shift(0, 0); }} onKeyDown={keys}
              className="h-full min-w-0 flex-1 cursor-grab touch-none truncate pl-3 text-left text-sm select-none">{now.title}</button>
          ) : (
            <>
              <button type="button" aria-label="Minimizar o vídeo" onClick={minimize} className="press mr-auto flex min-h-11 items-center gap-1 rounded-full pr-3 text-soft hover:text-ink lg:-ml-2"><span className="grid size-10 place-items-center"><Glyph icon="mini" /></span>Minimizar</button>
              <a href={songUrl({ ...video, media_id: now.id })} target="_blank" rel="noopener" aria-label="Abrir no YouTube" className={BUTTON}><Glyph icon="out" /></a>
            </>
          )}
          {mini && <button type="button" aria-label="Aumentar o vídeo" onClick={() => setMini(false)} className={BUTTON}><Glyph icon="large" /></button>}
          <button type="button" aria-label="Fechar o vídeo" onClick={close} className={BUTTON}><Glyph icon="close" /></button>
        </div>
        {/* O YouTube pede pelo menos 200 por 200 pontos. A API lê este endereço para saber qual da fila está tocando. */}
        <iframe ref={frame} title={`${kindLabel(video)}: ${video.title}`} src={`${embedUrl(video)}&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${start ? `&start=${start}` : ""}`} referrerPolicy="strict-origin-when-cross-origin"
          className={`block w-full bg-black ${mini ? "h-50 xl:aspect-video xl:h-auto" : "aspect-video max-h-[calc(100dvh-13rem)] min-h-50 lg:rounded-xl"}`} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
      </div>
      {large && (
        <div className="border-b border-line px-4 py-4 lg:border-0 lg:px-0">
          <h2 className="font-display text-xl leading-snug font-semibold text-balance break-words lg:text-2xl">{now.title}</h2>
          <p className="mt-1 text-soft">{now.note || kindLabel(video)}</p>
          {resumed.id === now.id && resumed.at > 0 && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-soft">Continuando de {clock(resumed.at * 1000)}
              <button type="button" onClick={() => { player.current?.seekTo(0, true); setResumed({ id: now.id, at: 0 }); }} className="press min-h-11 text-ink underline underline-offset-4">Ver do começo</button></p>
          )}
        </div>
      )}
      {large && at < clips.length - 1 && (
        <div className="px-4 pt-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:px-0 lg:pt-0">
          <h3 className="flex items-center font-medium lg:h-12">A seguir</h3>
          <ul>{clips.slice(at + 1).map((c, n) => <li key={c.id + n}><ClipRow clip={c} onClick={() => jump(at + 1 + n)} /></li>)}</ul>
        </div>
      )}
    </section>
  );
}
