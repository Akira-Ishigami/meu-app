import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { toggleAction } from "@/components/entry-row";
import { FormSheet } from "@/components/form-sheet";
import { PageHeader } from "@/components/ui";
import { WaterDay } from "@/components/water-day";
import { WaterFields } from "@/components/water-fields";
import { loadAgenda } from "@/lib/agenda";
import { nowLocal } from "@/lib/dates";
import { act } from "@/lib/offline/act";
import { requireUser } from "@/lib/supabase/server";
import { cupOf, isWater, WATER_DEFAULT } from "@/lib/water";

export const metadata: Metadata = { title: "Água" };

export default async function WaterPage() {
  const today = nowLocal().date;
  const cups = (await loadAgenda(await requireUser(), today, today))
    .filter((e) => e.kind === "lembrete" && e.time && isWater(e.title))
    .map((e) => ({ id: e.id, time: e.time!, done: Boolean(e.done), action: toggleAction(e), ml: cupOf(e.note) }));
  const start = { ...WATER_DEFAULT, ...(cups.length > 1 && { cup: cups[0].ml, goal: Math.min(4000, Math.max(1000, cups.reduce((n, c) => n + c.ml, 0))) }) };

  return (
    <>
      <PageHeader title="Água">
        {cups.length > 0 && <FormSheet title="Ajustar a água" trigger="Ajustar" triggerClassName="btn border border-line" action={act("saveWater")}><WaterFields start={start} /></FormSheet>}
      </PageHeader>
      {cups.length ? <WaterDay cups={cups} /> : (
        <div className="grid justify-items-start gap-4 rounded-2xl bg-surface p-5">
          <p>Copos espalhados do acordar até uma hora e meia antes de dormir. O app avisa em cada horário.</p>
          <ActionButton action={act("saveWater")} className="btn btn-primary">Ligar os 8 copos do dia</ActionButton>
          <FormSheet title="Ajustar a água" trigger="Escolher os horários" triggerClassName="btn btn-quiet -ml-4" action={act("saveWater")}><WaterFields start={start} /></FormSheet>
        </div>
      )}
      <Link href="/notificacoes" className="mt-6 inline-flex min-h-11 items-center text-soft hover:text-ink">Receber o aviso com o app fechado</Link>
    </>
  );
}
