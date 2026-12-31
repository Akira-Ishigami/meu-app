"use client";

import { useState } from "react";
import { hhmm } from "@/lib/dates";
import { WEEKDAYS } from "@/lib/recurrence";
import type { Frequency, ReadingPlan, Reminder, ReminderKind } from "@/lib/types";
import { Field } from "./ui";

export function ReminderFields({ reminder, plan, today }: {
  reminder?: Reminder;
  /** Sem passar, a tela não sabe qual é o plano: mantém o que o lembrete já tinha. */
  plan?: ReadingPlan | null;
  today: string;
}) {
  const [frequency, setFrequency] = useState<Frequency>(reminder?.frequency ?? "unica");
  const [kind, setKind] = useState<ReminderKind>(reminder?.kind ?? "geral");

  return (
    <>
      <Field label="Título">
        <input name="title" required maxLength={200} defaultValue={reminder?.title} autoFocus={!reminder} />
      </Field>
      <Field label="Detalhes">
        <textarea name="details" rows={2} defaultValue={reminder?.details} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Tipo">
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as ReminderKind)}>
            <option value="geral">Geral</option>
            <option value="leitura_biblica">Leitura bíblica</option>
          </select>
        </Field>
        <Field label="Repetição">
          <select name="frequency" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
            <option value="unica">Uma vez</option>
            <option value="diaria">Todo dia</option>
            <option value="semanal">Dias da semana</option>
            <option value="mensal">Todo mês</option>
          </select>
        </Field>
      </div>
      {frequency === "semanal" && (
        <fieldset>
          <legend className="mb-1.5 text-sm text-soft">Dias</legend>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((day, i) => (
              <label key={day} className="grid min-h-11 cursor-pointer place-items-center rounded-lg border border-line text-sm text-soft has-checked:border-accent has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-accent">
                <input type="checkbox" name="weekdays" value={i} defaultChecked={reminder?.weekdays.includes(i)} className="sr-only" />
                {day}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid grid-cols-2 gap-4">
        <Field label={frequency === "unica" ? "Data" : "Começa em"}>
          <input type="date" name="start_date" required defaultValue={reminder?.start_date ?? today} />
        </Field>
        <Field label="Horário">
          <input type="time" name="time" required defaultValue={reminder ? hhmm(reminder.time) : ""} />
        </Field>
        {frequency === "mensal" && (
          <Field label="Dia do mês">
            <input type="number" name="month_day" min={1} max={31} required defaultValue={reminder?.month_day ?? Number(today.slice(8))} />
          </Field>
        )}
        {frequency !== "unica" && (
          <Field label="Termina em (opcional)">
            <input type="date" name="end_date" defaultValue={reminder?.end_date ?? ""} />
          </Field>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="rings" defaultChecked={reminder?.rings} className="size-5 accent-accent" />Tocar como despertador
      </label>
      {kind === "leitura_biblica" && (
        <>
          <input type="hidden" name="reading_plan_id" value={plan?.id ?? reminder?.reading_plan_id ?? ""} />
          <p className="text-sm text-soft">
            {plan
              ? `Ligado ao plano "${plan.name}". Marcar a leitura do dia também conclui este lembrete.`
              : reminder?.reading_plan_id ? "Ligado ao seu plano de leitura."
              : "Você ainda não tem um plano de leitura. Crie um em Lembretes para ligar os dois."}
          </p>
        </>
      )}
    </>
  );
}
