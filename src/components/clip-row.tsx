import type { Clip } from "@/lib/music";
import { useSeen } from "@/lib/youtube-history";
import { Cover } from "./music";

/** Um vídeo na lista, como no YouTube: miniatura com a duração, título e canal. */
export function ClipRow({ clip, on, onClick }: { clip: Clip; on?: boolean; onClick: () => void }) {
  const { position = 0, length = 0 } = useSeen().find((s) => s.id === clip.id) ?? {};
  const watched = length ? Math.min(position / length, 1) : 0;
  return (
    <button type="button" aria-current={on || undefined} onClick={onClick} className="press flex w-full items-start gap-3 py-2 text-left">
      <span className="relative w-36 shrink-0 overflow-hidden rounded-lg">
        <Cover src={clip.cover} className="aspect-video w-full rounded-lg" />
        {clip.time && <span className="absolute right-1 bottom-1.5 rounded bg-black/80 px-1 text-xs font-medium text-white tabular-nums">{clip.time}</span>}
        {watched > 0.01 && <span role="img" aria-label={`${Math.round(watched * 100)}% assistido`} className="absolute inset-x-0 bottom-0 h-1 bg-white/30"><span className="block h-full bg-[#ff4e45]" style={{ width: `${watched * 100}%` }} /></span>}
      </span>
      <span className="min-w-0"><span className={`line-clamp-2 leading-snug break-words ${on ? "text-accent" : ""}`}>{clip.title}</span><span className="mt-0.5 block truncate text-sm text-soft">{clip.note}</span></span>
    </button>
  );
}
