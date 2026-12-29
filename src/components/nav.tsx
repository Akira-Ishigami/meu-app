"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ICONS, type Item } from "@/lib/areas";
import { Icon } from "./icon";
import { QuickMenu } from "./quick-menu";
import { SideMenu } from "./side-menu";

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

      <SideMenu pathname={pathname} />

      {pathname !== "/assistente" && !["/anotacoes/", "/biblia/", "/jogos/"].some((p) => pathname.startsWith(p)) && <QuickMenu />}
    </>
  );
}
