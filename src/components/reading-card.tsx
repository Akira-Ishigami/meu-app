import Link from "next/link";
import { passageHref } from "@/lib/bible";
import type { ReadingState } from "@/lib/queries";
import { CheckToggle } from "./actions";
import { act } from "@/lib/offline/act";

export function ReadingCard({ reading }: { reading: ReadingState }) {
  const { plan, days, current, late, readCount } = reading;
  const percent = Math.floor((readCount / days.length) * 100);
  return (
    <div className="rounded-xl bg-surface p-4">
      {current ? (
        <div className="flex items-start gap-3">
          <div className="pt-1">
            <CheckToggle checked={Boolean(current.read_at)} label={`Marcar como lido: ${current.passages}`} action={act("setDayRead", current.id)} />
          </div>
          <p className={`min-w-0 flex-1 font-display text-xl ${current.read_at ? "text-soft" : ""}`}>{current.passages}</p>
          <Link href={passageHref(current.passages)} className="btn border border-line">Ler</Link>
        </div>
      ) : (
        <p className="font-display text-xl">Plano concluído</p>
      )}
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label="Progresso da leitura" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-sm text-soft">
        <span>
          {plan.name}: {readCount} de {days.length} dias
          {late > 0 && `, ${late} em atraso`}
        </span>
        <Link href="/lembretes/leitura" className="inline-flex min-h-10 items-center underline underline-offset-4 hover:text-ink">Ver plano</Link>
      </div>
    </div>
  );
}
