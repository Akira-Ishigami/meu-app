"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { embedUrl, kindLabel, songUrl, type Song } from "@/lib/music";
import { closePlayer } from "@/lib/player";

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
  mini: "M4 5h16v14H4zM12 12h6v5h-6z", large: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7", close: "M6 6l12 12M18 6L6 18", out: "M14 5h5v5M19 5l-8 8M11 6H5v13h13v-6",
};
const Glyph = ({ icon }: { icon: keyof typeof ICON }) => <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[icon]} /></svg>;
const BUTTON = "press grid size-10 shrink-0 place-items-center rounded-full text-soft hover:text-ink";

/**
 * Vídeo do YouTube: grande, preso embaixo, ou janelinha que flutua num canto.
 * Só as classes mudam entre um e outro. Se a moldura saísse do lugar na página, o vídeo recomeçaria.
 */
export function VideoPlayer({ video }: { video: Song }) {
  const path = usePathname();
  const [mini, setMini] = useState(false);
  const [corner, setCorner] = useState<Corner>("baixo-esquerda");
  const [seen, setSeen] = useState(path);
  const box = useRef<HTMLElement>(null);
  const grab = useRef<{ x: number; y: number; moved: boolean }>(null);

  // Trocou de tela com o vídeo tocando: ele sai da frente sozinho.
  if (seen !== path) { setSeen(path); setMini(true); }

  useEffect(() => {
    // A janelinha flutua: só o vídeo grande empurra o resto da tela.
    document.documentElement.style.setProperty("--dock", mini ? "0rem" : "calc(3rem + var(--video))");
    return () => document.documentElement.style.setProperty("--dock", "0rem");
  }, [mini]);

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

  return (
    <section ref={box} aria-label="Vídeo tocando" data-mini={mini}
      className={mini ? `fixed z-15 w-60 h-60.5 overflow-hidden rounded-xl border border-line bg-raised shadow-xl shadow-black/60 ${CORNERS[corner]}`
        : "fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-ground md:bottom-0 md:left-56"}>
      <div className={`flex items-center ${mini ? "h-10" : "h-12 pr-1 pl-4"}`}>
        {mini ? (
          <button type="button" aria-label="Mudar o vídeo de canto" onPointerDown={down} onPointerMove={move} onPointerUp={drop} onPointerCancel={() => { grab.current = null; shift(0, 0); }} onKeyDown={keys}
            className="h-full min-w-0 flex-1 cursor-grab touch-none truncate pl-3 text-left text-sm select-none">{video.title}</button>
        ) : (
          <>
            <p className="min-w-0 flex-1 truncate">{video.title}</p>
            <a href={songUrl(video)} target="_blank" rel="noopener" aria-label="Abrir no YouTube" className={BUTTON}><Glyph icon="out" /></a>
          </>
        )}
        <button type="button" aria-label={mini ? "Aumentar o vídeo" : "Minimizar o vídeo"} onClick={() => setMini(!mini)} className={BUTTON}><Glyph icon={mini ? "large" : "mini"} /></button>
        <button type="button" aria-label="Fechar o vídeo" onClick={closePlayer} className={BUTTON}><Glyph icon="close" /></button>
      </div>
      {/* O YouTube pede pelo menos 200 por 200 pontos. */}
      <iframe key={video.id} title={`${kindLabel(video)}: ${video.title}`} src={embedUrl(video)} referrerPolicy="strict-origin-when-cross-origin"
        className={`block bg-black ${mini ? "h-50 w-full" : "mx-auto h-(--video) w-full max-w-md"}`} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
    </section>
  );
}
