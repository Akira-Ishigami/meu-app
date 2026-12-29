import type { Clip } from "@/lib/music";
import { Cover } from "./music";

/** Um vídeo na lista, como no YouTube: miniatura com a duração, título e canal. */
export function ClipRow({ clip, on, onClick }: { clip: Clip; on?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-current={on || undefined} onClick={onClick} className="press flex w-full items-start gap-3 py-2 text-left">
      <span className="relative w-36 shrink-0">
        <Cover src={clip.cover} className="aspect-video w-full rounded-lg" />
        {clip.time && <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 text-xs font-medium text-white tabular-nums">{clip.time}</span>}
      </span>
      <span className="min-w-0"><span className={`line-clamp-2 leading-snug break-words ${on ? "text-accent" : ""}`}>{clip.title}</span><span className="mt-0.5 block truncate text-sm text-soft">{clip.note}</span></span>
    </button>
  );
}
