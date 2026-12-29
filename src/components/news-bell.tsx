"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ICONS } from "@/lib/areas";
import { countNew } from "@/lib/news-seen";
import { Icon } from "./icon";

const FRESH = 5 * 60_000;
let last: { at: number; times: string[] } | undefined;

async function newsTimes(): Promise<string[]> {
  if (last && Date.now() - last.at < FRESH) return last.times;
  const response = await fetch("/api/noticias");
  if (!response.ok || response.redirected) return [];
  const { times } = (await response.json()) as { times: string[] };
  last = { at: Date.now(), times };
  return times;
}

/** Sininho das notícias de Vilhena, com quantas chegaram desde a última visita. */
export function NewsBell({ className = "" }: { className?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let here = true;
    const check = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      // Sem resposta, o sininho fica sem número.
      newsTimes().then((times) => { if (here) setCount(countNew(times)); }).catch(() => {});
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => { here = false; document.removeEventListener("visibilitychange", check); };
  }, []);
  return (
    <Link href="/noticias" aria-label={count ? `Notícias de Vilhena: ${count} ${count === 1 ? "nova" : "novas"}` : "Notícias de Vilhena"}
      className={`press relative grid size-11 place-items-center rounded-full border border-line bg-surface ${count ? "text-accent" : "text-soft"} ${className}`}>
      <Icon path={ICONS.notificacoes} />
      {count > 0 && <span aria-hidden className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-ground tabular-nums">{count > 9 ? "9+" : count}</span>}
    </Link>
  );
}
