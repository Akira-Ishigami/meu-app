"use client";

import { useState } from "react";
import { EVENT_CATEGORIES, type CalendarEvent, type EventCategory, type Repeat } from "@/lib/agenda";
import { hhmm } from "@/lib/dates";
import { Field } from "./ui";

export function EventFields({ event, date }: { event?: CalendarEvent; date: string }) {
  const [repeat, setRepeat] = useState<Repeat>(event?.repeat ?? "nenhuma");
  return (
    <>
      <Field label="Título"><input name="title" required maxLength={200} defaultValue={event?.title} autoFocus={!event} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Tipo">
          {/* Aniversário volta todo ano, então a repetição já vem marcada. */}
          <select name="category" defaultValue={event?.category ?? "compromisso"}
            onChange={(e) => { if ((e.target.value as EventCategory) === "aniversario") setRepeat("anual"); }}>
            {Object.entries(EVENT_CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Repete">
          <select name="repeat" value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
            <option value="nenhuma">Não repete</option>
            <option value="semanal">Toda semana</option>
            <option value="anual">Todo ano</option>
          </select>
        </Field>
      </div>
      <Field label="Data"><input type="date" name="event_date" required defaultValue={event?.event_date ?? date} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Começa (opcional)"><input type="time" name="start_time" defaultValue={event?.start_time ? hhmm(event.start_time) : ""} /></Field>
        <Field label="Termina (opcional)"><input type="time" name="end_time" defaultValue={event?.end_time ? hhmm(event.end_time) : ""} /></Field>
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="rings" defaultChecked={event?.rings} className="size-5 accent-accent" />Tocar como despertador
      </label>
      <Field label="Local"><input name="location" maxLength={300} defaultValue={event?.location} /></Field>
      <Field label="Detalhes"><textarea name="details" rows={2} defaultValue={event?.details} /></Field>
    </>
  );
}
