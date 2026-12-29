"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { SOURCES, type Source } from "@/lib/music";

/** As rádios não são um serviço de links: têm tela própria. */
const PLACES = { ...SOURCES, radio: { label: "Rádios", home: "https://radio.garden/", color: "#e58f7b" } } as const;
type Place = Source | "radio";

const SAVED = "meu-dia-musica-em";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
const chosen = (): Place => { const s = localStorage.getItem(SAVED); return s && s in PLACES ? (s as Place) : "spotify"; };
const Dot = ({ source }: { source: Place }) => <span className="size-3 shrink-0 rounded-full" style={{ background: PLACES[source].color }} aria-hidden />;

/** Troca de serviço sem sair da tela. O aparelho lembra o último. */
export function MusicHub({ panels }: { panels: Record<Place, ReactNode> }) {
  const source = useSyncExternalStore(subscribe, chosen, () => "spotify" as const);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  function pick(next: Place) {
    localStorage.setItem(SAVED, next);
    setOpen(false);
    listeners.forEach((l) => l());
  }
  return (
    <div className="music-wide">
      <div className="mb-5 flex items-center gap-2">
        <div ref={box} className="relative">
          <button type="button" aria-expanded={open} aria-label={`Trocar de serviço. Agora: ${PLACES[source].label}`} onClick={() => setOpen(!open)} className="btn min-h-11 gap-2.5 rounded-xl bg-surface px-4">
            <Dot source={source} />{PLACES[source].label}
            <svg viewBox="0 0 24 24" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {open && (
            <ul className="absolute top-full left-0 z-20 mt-2 w-56 rounded-xl border border-line bg-raised p-1 shadow-xl shadow-black/50">
              {(Object.keys(PLACES) as Place[]).map((s) => (
                <li key={s}>
                  <button type="button" aria-current={s === source} onClick={() => pick(s)} className={`press flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left ${s === source ? "bg-surface font-medium" : "text-soft"}`}><Dot source={s} />{PLACES[s].label}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <a href={PLACES[source].home} target="_blank" rel="noopener" className="btn btn-quiet min-h-11 px-3 text-sm">{source === "radio" ? "Abrir o Radio Garden" : "Abrir o app"}</a>
      </div>
      <div key={source} className="rise">{panels[source]}</div>
    </div>
  );
}
