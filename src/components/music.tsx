"use client";

import { useEffect } from "react";
import { embedUrl, kindLabel, songUrl, type Song } from "@/lib/music";
import { clearError, closePlayer, command, playSong, refreshTrack, usePlayer } from "@/lib/player";

export function SongButtons({ song, connected }: { song: Song; connected: boolean }) {
  const { embed } = usePlayer();
  const active = embed?.id === song.id;
  return (
    <>
      <button type="button" className={`btn press ${active ? "border border-accent text-accent" : "btn-primary"}`} onClick={() => (active ? closePlayer() : playSong(song, connected))}>{active ? "Fechar" : "Tocar aqui"}</button>
      <a href={songUrl(song)} target="_blank" rel="noopener" className="btn border border-line">Abrir no {song.source === "spotify" ? "Spotify" : "YouTube"}</a>
    </>
  );
}

const ICON = {
  previous: "M7 6v12M18 6l-8 6 8 6z", next: "M17 6v12M6 6l8 6-8 6z", play: "M8 5l11 7-11 7z", pause: "M9 6v12M15 6v12", close: "M6 6l12 12M18 6L6 18",
};
function Control({ icon, label, onClick, main }: { icon: keyof typeof ICON; label: string; onClick: () => void; main?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={`press grid size-11 shrink-0 place-items-center rounded-full ${main ? "bg-accent text-ground" : "text-soft"}`}>
      <svg viewBox="0 0 24 24" className="size-5" fill={icon === "play" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={icon === "pause" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[icon]} /></svg>
    </button>
  );
}

export function MusicPlayer() {
  const { embed, track, device, error } = usePlayer();
  // O YouTube exige um tocador de pelo menos 200 por 200, sem nada por cima.
  const dock = embed ? (embed.source === "youtube" ? "13.5rem" : "6rem") : track ? "4.5rem" : error ? "3.5rem" : "0rem";
  useEffect(() => {
    document.documentElement.style.setProperty("--dock", dock);
  }, [dock]);
  useEffect(() => {
    if (!track || !device) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") void refreshTrack(); }, 8000);
    return () => clearInterval(timer);
  }, [track, device]);
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(clearError, 9000);
    return () => clearTimeout(timer);
  }, [error]);

  if (!embed && !track && !error) return null;
  return (
    <section aria-label="Tocando" className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-ground py-2 pr-1 pl-3 md:bottom-0 md:left-56">
      {error && <p role="alert" className={`text-sm text-danger ${embed || track ? "absolute inset-x-0 bottom-full border-t border-line bg-ground px-4 py-2" : "flex min-h-10 items-center pr-3"}`}>{error}</p>}
      {embed ? (
        <div className="flex items-start gap-1">
          <iframe key={embed.id} title={`${kindLabel(embed)}: ${embed.title}`} src={embedUrl(embed)} height={embed.source === "youtube" ? 200 : 80} referrerPolicy="strict-origin-when-cross-origin"
            className="min-w-0 flex-1 rounded-xl" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
          <Control icon="close" label="Fechar a música" onClick={closePlayer} />
        </div>
      ) : track && (
        <div className="flex items-center gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- capa servida pelo Spotify */}
          {track.cover && <img src={track.cover} alt="" className="mr-2 size-12 shrink-0 rounded-sm object-cover" />}
          <p className="min-w-0 flex-1 leading-tight"><span className="block truncate">{track.title}</span><span className="block truncate text-sm text-soft">{track.artist || "Spotify"}</span></p>
          <span className="max-[22rem]:hidden"><Control icon="previous" label="Anterior" onClick={() => command("previous")} /></span>
          <Control icon={track.paused ? "play" : "pause"} label={track.paused ? "Tocar" : "Pausar"} onClick={() => command("toggle")} main />
          <Control icon="next" label="Próxima" onClick={() => command("next")} />
          <Control icon="close" label="Fechar a música" onClick={closePlayer} />
        </div>
      )}
    </section>
  );
}
