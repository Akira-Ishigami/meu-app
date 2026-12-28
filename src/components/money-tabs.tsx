import Link from "next/link";

const TABS = [["/gastos", "Ganhos e gastos"], ["/gastos/desejos", "Desejos"]] as const;

/** Troca entre o que já aconteceu e o que a pessoa quer comprar. */
export function MoneyTabs({ current }: { current: (typeof TABS)[number][0] }) {
  return (
    <nav aria-label="Dinheiro" className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={href === current ? "page" : undefined}
          className={`press inline-flex min-h-11 items-center justify-center rounded-lg ${href === current ? "bg-raised font-medium text-ink" : "text-soft hover:text-ink"}`}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
