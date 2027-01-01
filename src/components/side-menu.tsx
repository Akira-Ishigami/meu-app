"use client";

import Link from "next/link";
import { useState } from "react";
import { AREAS, ICONS, type Item } from "@/lib/areas";
import { Icon } from "./icon";

const ALL = AREAS.flatMap((a) => a.items);
const pick = (...hrefs: string[]) => hrefs.map((href) => ALL.find((i) => i.href === href)!);

/** Menu do computador: o que se usa todo dia fica sempre à vista, e o resto em grupos que abrem e fecham. */
export const TOP = pick("/", "/agenda", "/tarefas", "/emails", "/assistente");
export const GROUPS: { title: string; icon: string; items: Item[] }[] = [
  { title: "Dinheiro", icon: ICONS.gastos, items: pick("/gastos", "/gastos/desejos", "/gastos/cotacoes", "/gastos/avisos") },
  { title: "Não esquecer", icon: ICONS.lembretes, items: pick("/lembretes", "/anotacoes", "/listas", "/guardei") },
  { title: "Rotina", icon: ICONS.agua, items: pick("/biblia", "/agua", "/despertador", "/computadores") },
  { title: "Lazer", icon: ICONS.musica, items: pick("/musica", "/noticias", "/jogos") },
];
/** Conectar o Claude fica dentro de Configurações. */
export const APP = pick("/notificacoes", "/configuracoes");

const row = "flex min-h-9 w-full items-center gap-3 rounded-lg px-3 text-left whitespace-nowrap";
const tone = (on: boolean) => (on ? "bg-surface text-ink" : "text-soft hover:text-ink");

export function SideMenu({ pathname }: { pathname: string }) {
  // O que a pessoa abriu ou fechou vale mais; sem isso, fica aberto só o grupo da tela atual.
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const inside = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  // Vale o endereço mais específico: Desejos fica dentro de Ganhos e gastos.
  const current = [...TOP, ...GROUPS.flatMap((g) => g.items), ...APP].filter((i) => inside(i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const link = ({ href, label, icon }: Item) => (
    <li key={href}>
      <Link href={href} aria-current={current === href ? "page" : undefined} className={`${row} ${tone(current === href)}`}>
        <Icon path={icon} className="size-5 shrink-0" />{label}
      </Link>
    </li>
  );

  return (
    <nav aria-label="Principal" className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-line md:flex">
      <p className="px-6 pt-8 pb-5 font-display text-lg font-semibold">Meu Dia</p>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <ul>{TOP.map(link)}</ul>
        <ul className="mt-4 border-t border-line pt-4">
          {GROUPS.map(({ title, icon, items }, i) => {
            const here = items.some((item) => item.href === current);
            const open = chosen[title] ?? here;
            return (
              <li key={title}>
                <button type="button" aria-expanded={open} aria-controls={`menu-${i}`} onClick={() => setChosen({ ...chosen, [title]: !open })}
                  className={`${row} ${here && !open ? "bg-surface text-ink" : open ? "text-ink" : "text-soft hover:text-ink"}`}>
                  <Icon path={icon} className="size-5 shrink-0" />{title}
                  <Icon path="M9 6l6 6-6 6" className={`ml-auto size-4 text-soft transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
                </button>
                <div id={`menu-${i}`} inert={!open} className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                  <ul className="overflow-hidden">
                    {items.map(({ href, label }) => (
                      <li key={href}>
                        <Link href={href} aria-current={current === href ? "page" : undefined} className={`flex min-h-9 items-center rounded-lg pr-2 pl-11 whitespace-nowrap ${tone(current === href)}`}>{label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <ul className="border-t border-line p-3">{APP.map(link)}</ul>
    </nav>
  );
}
