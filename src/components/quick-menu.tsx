"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ICONS } from "@/lib/areas";
import { Icon } from "./icon";

const ITEMS = [
  { href: "/jogos", label: "Jogos", icon: ICONS.jogos },
  { href: "/musica", label: "Música", icon: ICONS.musica },
  { href: "/emails", label: "E-mails", icon: ICONS.emails },
  { href: "/assistente", label: "Claude", icon: ICONS.assistente },
];

/** Botão flutuante que abre os atalhos. */
export function QuickMenu() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [open]);
  return (
    <div className="quick hide-typing md:hidden">
      {open && <button type="button" tabIndex={-1} aria-label="Fechar atalhos" className="fixed inset-0 z-20 bg-black/60" onClick={() => setOpen(false)} />}
      <div className="hide-watching fixed right-3 bottom-[calc(4.5rem+var(--dock)+var(--alert)+env(safe-area-inset-bottom))] z-20 grid justify-items-end gap-2">
        {open && (
          <ul id="atalhos" className="rise mb-1 grid justify-items-end gap-2">
            {ITEMS.map(({ href, label, icon }) => (
              <li key={href}>
                <Link href={href} onClick={() => setOpen(false)} className="press flex min-h-13 items-center gap-3 rounded-full border border-line bg-raised pr-4 pl-5 text-lg shadow-lg shadow-black/40">
                  {label}<span className="text-accent"><Icon path={icon} /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <button type="button" aria-label="Atalhos" aria-expanded={open} aria-controls="atalhos" onClick={() => setOpen(!open)}
          className="press grid size-12 place-items-center rounded-full border border-line bg-raised text-ink shadow-lg shadow-black/40">
          <span className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}><Icon path="M5 15l7-7 7 7" className="size-6" /></span>
        </button>
      </div>
    </div>
  );
}
