"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { NEWS_KINDS, type News, type NewsKind } from "@/lib/news";
import { markSeen, seenBefore } from "@/lib/news-seen";

export type NewsRow = News & { day: string; time: string };
const never = () => () => {};

/** Filtro por assunto no próprio aparelho: funciona também na cópia sem internet. */
export function NewsBoard({ rows }: { rows: NewsRow[] }) {
  const [kind, setKind] = useState<NewsKind | "todas">("todas");
  const before = useSyncExternalStore(never, seenBefore, () => "");
  const newest = rows.reduce((max, r) => (r.at > max ? r.at : max), "");
  useEffect(() => markSeen(newest), [newest]);

  const local = rows.filter((r) => r.kind !== "regiao");
  const count = (k: NewsKind) => rows.filter((r) => r.kind === k).length;
  const shown = kind === "todas" ? local : rows.filter((r) => r.kind === kind);
  const days = [...new Set(shown.map((r) => r.day))];
  const chips: [NewsKind | "todas", string, number][] = [["todas", "Vilhena", local.length], ...(Object.keys(NEWS_KINDS) as NewsKind[]).filter((k) => count(k) > 0).map((k): [NewsKind, string, number] => [k, NEWS_KINDS[k], count(k)])];

  return (
    <>
      <div role="group" aria-label="Assunto" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
        {chips.map(([value, label, total]) => (
          <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}
            className={`press inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 ${kind === value ? "border-accent bg-raised font-medium text-ink" : "border-line text-soft hover:text-ink"}`}>
            {label}<span className="text-sm text-soft tabular-nums">{total}</span>
          </button>
        ))}
      </div>
      {days.map((day) => (
        <section key={`${kind} ${day}`} className="rise mt-5">
          <h2 className="mb-1 font-medium text-soft first-letter:uppercase">{day}</h2>
          <ul className="divide-y divide-line border-y border-line">
            {shown.filter((r) => r.day === day).map((r) => (
              <li key={r.link}>
                <a href={r.link} target="_blank" rel="noopener noreferrer" className="press block py-3.5">
                  <span className="flex flex-wrap items-center gap-x-2 text-sm text-soft">
                    {before && r.at > before && <span className="rounded-md bg-accent px-1.5 font-medium text-ground">Nova</span>}
                    {kind === "todas" && r.kind !== "outras" && <span className="text-accent">{NEWS_KINDS[r.kind]}</span>}
                    <span>{r.source}, <span className="tabular-nums">{r.time}</span></span>
                  </span>
                  <span className="mt-1 block text-lg leading-snug break-words">{r.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
