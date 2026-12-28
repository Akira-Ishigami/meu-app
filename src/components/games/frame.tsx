import type { ReactNode } from "react";
import Link from "next/link";
import { PageHeader } from "../ui";

/** Título, como se joga e o tabuleiro: igual em todos os jogos. */
export function GameFrame({ title, how, children }: { title: string; how: string; children: ReactNode }) {
  return (
    <>
      <PageHeader title={title}><Link href="/jogos" className="btn btn-quiet px-3 text-sm">Outros jogos</Link></PageHeader>
      <p className="mb-5 text-soft">{how}</p>
      {children}
    </>
  );
}

export function Score({ items }: { items: [label: string, value: string | number][] }) {
  return (
    <dl className="mb-4 flex gap-8">
      {items.map(([label, value]) => (
        <div key={label}><dt className="text-sm text-soft">{label}</dt><dd className="font-display text-2xl font-semibold tabular-nums">{value}</dd></div>
      ))}
    </dl>
  );
}
