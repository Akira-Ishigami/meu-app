import Link from "next/link";
import type { ReactNode } from "react";
import { ShrinkHeader } from "./shrink-header";

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <ShrinkHeader className="mb-4 flex min-h-14 items-center justify-between gap-4">
      <h1 data-pin="21" className="min-w-0 break-words hyphens-auto font-display text-[clamp(1.75rem,9vw,2.25rem)] leading-tight font-semibold tracking-tight">{title}</h1>
      {children && <div data-keep className="shrink-0">{children}</div>}
    </ShrinkHeader>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="mb-1 font-medium text-soft">{title}</h2>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="border-y border-line py-6 text-soft">{children}</p>
);

export const List = ({ children }: { children: ReactNode }) => (
  <ul className="rise divide-y divide-line border-y border-line">{children}</ul>
);

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm text-soft">
      {label}
      {children}
    </label>
  );
}

export function Filters({ options, current, param, base }: {
  options: [value: string, label: string][];
  current: string;
  param: string;
  base: Record<string, string>;
}) {
  return (
    <div className="flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]">
      {options.map(([value, label]) => (
        <Link
          key={value}
          href={{ query: { ...base, [param]: value } }}
          scroll={false}
          aria-current={value === current ? "true" : undefined}
          className={`inline-flex min-h-10 shrink-0 items-center rounded-lg px-3 text-sm whitespace-nowrap ${
            value === current ? "bg-raised text-ink" : "text-soft hover:text-ink"
          }`}
        >
          {label}
        </Link>
      ))}
    </div>
  );
}
