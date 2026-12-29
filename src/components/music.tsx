"use client";

import { useEffect, useRef, useState } from "react";
import { VideoPlayer } from "@/components/video-player";
import { clock, embedHeight, embedUrl, kindLabel, SOURCES, songUrl, type Song } from "@/lib/music";
import { clearError, closePlayer, command, cycleRepeat, pauseRadio, playRadio, playSong, positionOf, refreshTrack, seek, setVolume, toggleShuffle, usePlayer, type Track } from "@/lib/player";

export function SongButtons({ song, connected }: { song: Song; connected: boolean }) {
  const { embed } = usePlayer();
  const active = embed?.id === song.id;
  return (
    <>
      <button type="button" className={`btn press ${active ? "border border-accent text-accent" : "btn-primary"}`} onClick={() => (active ? closePlayer() : playSong(song, connected))}>{active ? "Fechar" : "Tocar aqui"}</button>
      <a href={songUrl(song)} target="_blank" rel="noopener" className="btn border border-line">Abrir no {SOURCES[song.source].label}</a>
    </>
  );
}

const ICON = {
  previous: "M7 6v12M18 6l-8 6 8 6z", next: "M17 6v12M6 6l8 6-8 6z", play: "M8 5l11 7-11 7z", pause: "M9 6v12M15 6v12", close: "M6 6l12 12M18 6L6 18",
  shuffle: "M3 7h4l9 10h5M3 17h4l2.5-2.8M13.500 9.800L16 7h5M18.500 4.500L21 7l-2.500 2.500M18.500 14.500L21 17l-2.500 2.500",
  repeat: "M4 11V9a3 3 0 013-3h13M17 3l3 3-3 3M20 13v2a3 3 0 01-3 3H4M7 21l-3-3 3-3",
};
function Control({ icon, label, onClick, main, on, badge, className = "size-11" }: { icon: keyof typeof ICON; label: string; onClick: () => void; main?: boolean; on?: boolean; badge?: string; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={on} className={`press relative grid ${className} shrink-0 place-items-center rounded-full ${main ? "bg-accent text-ground" : on ? "text-accent" : "text-soft"}`}>
      <svg viewBox="0 0 24 24" className={main && className !== "size-11" ? "size-7" : "size-5"} fill={icon === "play" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={icon === "pause" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[icon]} /></svg>
      {badge && <span className="absolute right-1 bottom-1 text-xs leading-none font-semibold" aria-hidden>{badge}</span>}
    </button>
  );
}

const REPEAT_LABEL = ["Repetir: desligado", "Repetir: a lista", "Repetir: esta música"];
const Shuffle = ({ track }: { track: Track }) => <Control icon="shuffle" label="Aleatório" on={Boolean(track.shuffle)} onClick={toggleShuffle} />;
const RepeatButton = ({ track }: { track: Track }) => <Control icon="repeat" label={REPEAT_LABEL[track.repeat ?? 0]} on={Boolean(track.repeat)} badge={track.repeat === 2 ? "1" : undefined} onClick={cycleRepeat} />;
const PlayButton = ({ track, className }: { track: Track; className?: string }) => <Control icon={track.paused ? "play" : "pause"} label={track.paused ? "Tocar" : "Pausar"} onClick={() => command("toggle")} main className={className} />;

/** Barra de tempo: arrastar pula para outro ponto da música. */
function Timeline({ track }: { track: Track }) {
  const [, tick] = useState(0);
  const [drag, setDrag] = useState<number>();
  useEffect(() => {
    if (track.paused) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") tick((n) => n + 1); }, 1000);
    return () => clearInterval(timer);
  }, [track.paused]);
  // Só o relógio sabe em que segundo a música está; o intervalo acima redesenha a cada segundo.
  const now = drag ?? positionOf(track);
  const total = track.duration ?? 0;
  const drop = () => { if (drag !== undefined) { seek(drag); setDrag(undefined); } };
  return (
    <div className="flex items-center gap-2 text-xs text-soft tabular-nums">
      <span className="w-10 text-right">{clock(now)}</span>
      <input type="range" aria-label="Posição na música" aria-valuetext={`${clock(now)} de ${clock(total)}`} min={0} max={total || 1} step={1000} value={now} disabled={!total}
        onChange={(e) => setDrag(Number(e.target.value))} onPointerUp={drop} onKeyUp={drop} onBlur={drop} className="music-range min-w-0 flex-1" style={{ "--fill": `${total ? (now / total) * 100 : 0}%` } as React.CSSProperties} />
      <span className="w-10">{clock(total)}</span>
    </div>
  );
}

/** Tela cheia do que está tocando, para o celular. */
function NowPlaying({ track, onClose }: { track: Track; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // O foco fica na tela, e não na barra de tempo, que é o primeiro controle.
  useEffect(() => { dialog.current?.showModal(); dialog.current?.focus(); }, []);
  return (
    <dialog ref={dialog} tabIndex={-1} className="sheet outline-none" aria-label="Tocando agora" onClose={onClose}>
      <div className="grid gap-5">
        <Cover src={track.cover} className="mx-auto aspect-square w-full max-w-[min(20rem,42dvh)] rounded-2xl" />
        <p className="text-center"><span className="block font-display text-2xl font-semibold text-balance break-words">{track.title}</span><span className="block text-soft">{track.artist}</span></p>
        <Timeline track={track} />
        <div className="flex items-center justify-between">
          <Shuffle track={track} />
          <Control icon="previous" label="Anterior" onClick={() => command("previous")} className="size-13" />
          <PlayButton track={track} className="size-16" />
          <Control icon="next" label="Próxima" onClick={() => command("next")} className="size-13" />
          <RepeatButton track={track} />
        </div>
        <button type="button" className="btn border border-line" onClick={() => dialog.current?.close()}>Voltar</button>
      </div>
    </dialog>
  );
}

export function Cover({ src, className }: { src?: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- capa servida pelo Spotify ou pelo YouTube
  return src ? <img src={src} alt="" loading="lazy" className={`${className} bg-raised object-cover`} />
    : <span className={`${className} grid place-items-center bg-raised text-soft`} aria-hidden><svg viewBox="0 0 24 24" className="size-2/5 max-w-12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z" /></svg></span>;
}

export function MusicPlayer() {
  const { embed, track, radio, device, error, volume } = usePlayer();
  const [open, setOpen] = useState(false);
  // Nada pode ficar por cima do tocador do serviço.
  const dock = embed ? `${embedHeight(embed) / 16 + 1}rem` : track ? "var(--player)" : radio ? "5rem" : error ? "3.5rem" : "0rem";
  // O vídeo cuida do próprio espaço, que muda quando ele é minimizado.
  const video = embed?.source === "youtube";
  useEffect(() => {
    if (!video) document.documentElement.style.setProperty("--dock", dock);
  }, [dock, video]);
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

  if (!embed && !track && !radio && !error) return null;
  if (embed && video) return <VideoPlayer key={embed.id} video={embed} />;
  return (
    <section aria-label="Tocando" className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-ground py-2 pr-1 pl-3 md:bottom-0 md:left-56 md:pr-3">
      {error && <p role="alert" className={`text-sm text-danger ${embed || track || radio ? "absolute inset-x-0 bottom-full border-t border-line bg-ground px-4 py-2" : "flex min-h-10 items-center pr-3"}`}>{error}</p>}
      {embed ? (
        <div className="flex items-start gap-1">
          <iframe key={embed.id} title={`${kindLabel(embed)}: ${embed.title}`} src={embedUrl(embed)} height={embedHeight(embed)} referrerPolicy="strict-origin-when-cross-origin"
            className="min-w-0 flex-1 rounded-xl" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
          <Control icon="close" label="Fechar a música" onClick={closePlayer} />
        </div>
      ) : radio ? (
        <div className="flex h-16 items-center gap-3">
          <Cover className="size-12 shrink-0 rounded-md" />
          <p className="min-w-0 flex-1 leading-tight"><span className="block truncate">{radio.station.name}</span><span className="block truncate text-sm text-soft" role="status">{{ abrindo: "Abrindo a rádio...", tocando: "Ao vivo", parada: "Pausada" }[radio.status]}</span></p>
          <Control icon={radio.status === "parada" ? "play" : "pause"} label={radio.status === "parada" ? "Tocar" : "Pausar"} onClick={() => (radio.status === "parada" ? playRadio(radio.station) : pauseRadio())} main />
          <Control icon="close" label="Fechar a música" onClick={closePlayer} />
        </div>
      ) : track && (
        <div className="flex h-16 items-center gap-1 md:grid md:h-20 md:grid-cols-[1fr_minmax(0,1.4fr)_1fr] md:gap-4">
          <button type="button" aria-label={`Abrir o tocador: ${track.title}`} onClick={() => setOpen(true)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <Cover src={track.cover} className="size-12 shrink-0 rounded-md" />
            <span className="min-w-0 leading-tight"><span className="block truncate">{track.title}</span><span className="block truncate text-sm text-soft">{track.artist || "Spotify"}</span></span>
          </button>
          <div className="flex shrink-0 items-center md:block">
            <div className="flex items-center justify-center">
              <span className="hidden md:block"><Shuffle track={track} /></span>
              <span className="max-[22rem]:hidden"><Control icon="previous" label="Anterior" onClick={() => command("previous")} /></span>
              <PlayButton track={track} />
              <Control icon="next" label="Próxima" onClick={() => command("next")} />
              <span className="hidden md:block"><RepeatButton track={track} /></span>
            </div>
            <div className="hidden md:block"><Timeline track={track} /></div>
          </div>
          <div className="flex items-center justify-end gap-2">
            {!device && <input type="range" aria-label="Volume" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="music-range hidden w-28 pointer-fine:md:block" style={{ "--fill": `${volume * 100}%` } as React.CSSProperties} />}
            <Control icon="close" label="Fechar a música" onClick={closePlayer} />
          </div>
        </div>
      )}
      {open && track && <NowPlaying track={track} onClose={() => setOpen(false)} />}
    </section>
  );
}
