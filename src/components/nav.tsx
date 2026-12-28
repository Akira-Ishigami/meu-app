"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AREAS, ICONS, type Item } from "@/lib/areas";
import { Icon } from "./icon";
import { QuickMenu } from "./quick-menu";

export { Icon };

const TABS: Item[] = [
  { href: "/", label: "Hoje", icon: ICONS.hoje },
  { href: "/agenda", label: "Agenda", icon: ICONS.agenda },
  { href: "/gastos", label: "Dinheiro", icon: ICONS.gastos },
  { href: "/biblia", label: "Bíblia", icon: ICONS.biblia },
  { href: "/anotacoes", label: "Anotações", icon: ICONS.anotacoes },
  { href: "/mais", label: "Mais", icon: ICONS.mais },
];

export function Nav() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  // No menu lateral vale o endereço mais específico: Desejos fica dentro de Dinheiro.
  const area = AREAS.flatMap((a) => a.items).filter((i) => isActive(i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  // Telas sem aba própria pertencem a "Mais".
  const tab = TABS.find((t) => isActive(t.href))?.href ?? "/mais";

  return (
    <>
      <nav aria-label="Principal" className="hide-typing fixed inset-x-0 bottom-0 z-10 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)] md:hidden">
        <span aria-hidden className="absolute top-0 left-0 grid w-1/6 justify-items-center transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(${TABS.findIndex((t) => t.href === tab) * 100}%)` }}>
          <span className="h-0.75 w-10 rounded-b-full bg-accent" />
        </span>
        <ul className="grid grid-cols-6">
          {TABS.map(({ href, label, icon }) => (
            <li key={href}>
              <Link href={href} aria-current={tab === href ? "page" : undefined}
                className={`press flex min-h-15 flex-col items-center justify-center gap-1 text-[clamp(0.625rem,2.9vw,0.75rem)] ${tab === href ? "text-ink" : "text-soft"}`}>
                <span className={tab === href ? "tab-hop" : ""}><Icon path={icon} /></span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label="Principal" className="fixed inset-y-0 left-0 hidden w-56 overflow-y-auto border-r border-line px-3 py-8 md:block">
        <p className="mb-5 px-3 font-display text-lg font-semibold">Meu Dia</p>
        {AREAS.map(({ title, items }) => (
          <div key={title} className="mb-5">
            <p className="px-3 pb-1 text-sm text-soft">{title}</p>
            <ul>
              {items.map(({ href, label, icon }) => (
                <li key={href}>
                  <Link href={href} aria-current={area === href ? "page" : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-lg px-3 ${area === href ? "bg-surface text-ink" : "text-soft hover:text-ink"}`}>
                    <Icon path={icon} className="size-5" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {pathname !== "/assistente" && !["/anotacoes/", "/biblia/", "/jogos/"].some((p) => pathname.startsWith(p)) && <QuickMenu />}
    </>
  );
}
