import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckToggle } from "@/components/actions";
import { List, PageHeader } from "@/components/ui";
import { passageHref } from "@/lib/bible";
import { addDays, formatRelative, nowLocal } from "@/lib/dates";
import { getReading } from "@/lib/queries";
import { act } from "@/lib/offline/act";

export const metadata: Metadata = { title: "Plano de leitura" };

const BLOCK = 30;

export default async function ReadingPage() {
  const today = nowLocal().date;
  const reading = await getReading(today);
  if (!reading) redirect("/lembretes");
  const { plan, days, current, readCount } = reading;
  const blocks = Array.from({ length: Math.ceil(days.length / BLOCK) }, (_, i) => days.slice(i * BLOCK, (i + 1) * BLOCK));

  return (
    <>
      <Link href="/lembretes" className="inline-flex min-h-10 items-center text-sm text-soft hover:text-ink">Voltar aos lembretes</Link>
      <PageHeader title={plan.name} />
      <p className="mb-4 text-soft">{readCount} de {days.length} dias lidos</p>
      {blocks.map((block) => (
        <details key={block[0].id} open={current ? block.includes(current) : false} className="border-b border-line">
          <summary className="min-h-12 py-3">
            Dias {block[0].day_number} a {block.at(-1)!.day_number}
            <span className="ml-3 text-sm text-soft">{block.filter((d) => d.read_at).length} de {block.length}</span>
          </summary>
          <List>
            {block.map((d) => (
              <li key={d.id} className="flex items-center gap-4 py-3">
                <CheckToggle checked={Boolean(d.read_at)} label={`Marcar como lido: ${d.passages}`} action={act("setDayRead", d.id)} />
                <div className="min-w-0">
                  <Link href={passageHref(d.passages)} prefetch={false} className={`underline-offset-4 hover:underline ${d.read_at ? "text-soft" : ""}`}>{d.passages}</Link>
                  <p className="text-sm text-soft">Dia {d.day_number}, {formatRelative(addDays(plan.start_date, d.day_number - 1), today)}</p>
                </div>
              </li>
            ))}
          </List>
        </details>
      ))}
    </>
  );
}
