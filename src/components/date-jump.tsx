"use client";

import { useRouter } from "next/navigation";

/** Nome do período. Tocar abre o calendário para ir direto a qualquer data. */
export function DateJump({ label, date, query }: { label: string; date: string; query: Record<string, string> }) {
  const router = useRouter();
  return (
    <label className="relative inline-flex min-h-11 items-center rounded-lg px-1 whitespace-nowrap underline decoration-line underline-offset-4 has-focus-visible:outline-2 has-focus-visible:outline-accent">
      <span className="first-letter:uppercase">{label}</span>
      <input key={date} type="date" defaultValue={date} aria-label={`Escolher outra data. Agora: ${label}`} className="absolute inset-0 cursor-pointer opacity-0"
        onClick={(event) => { try { event.currentTarget.showPicker(); } catch { /* Sem calendário próprio, o campo comum continua funcionando. */ } }}
        onChange={(event) => {
          if (event.target.value >= "2000-01-01") router.push(`/gastos?${new URLSearchParams({ ...query, data: event.target.value })}`, { scroll: false });
        }} />
    </label>
  );
}
