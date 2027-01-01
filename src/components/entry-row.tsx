import Link from "next/link";
import type { Entry } from "@/lib/agenda";
import { MISSED } from "@/lib/answers";
import { ActionButton, CheckToggle } from "./actions";
import { entryColor, isRoutine } from "./entry-color";
import { BillFields } from "./bill-fields";
import { EventFields } from "./event-form";
import { EditMark, FormSheet } from "./form-sheet";
import { ReminderFields } from "./reminder-fields";
import { SwipeRow } from "./swipe";
import { TaskFields } from "./task-item";
import { act } from "@/lib/offline/act";

export function toggleAction(e: Entry) {
  if (e.kind === "tarefa") return act("setTaskDone", e.id);
  if (e.kind === "leitura") return act("setDayRead", e.id);
  if (e.kind === "lembrete") return act("setReminderDone", e.id, e.date);
  return act("setBillPaid", e.id, e.date);
}

/** O formulário do que a linha mostra. Feriado e leitura do plano não têm o que editar. */
function editing(e: Entry) {
  if (e.task) return { title: "Editar tarefa", action: act("saveTask", e.id), remove: { action: act("archiveTask", e.id, true) }, fields: <TaskFields task={e.task} /> };
  if (e.reminder) return { title: "Editar lembrete", action: act("saveReminder", e.id), remove: { action: act("archiveReminder", e.id, true), confirm: "Apagar este lembrete de todas as datas?" }, fields: <ReminderFields reminder={e.reminder} today={e.date} /> };
  if (e.bill) return { title: "Editar conta", action: act("saveBill", e.id), remove: { action: act("archiveItem", "bills", e.id, true), confirm: "Apagar esta conta? Ela deixa de aparecer nos próximos meses." }, fields: <BillFields bill={e.bill} /> };
}

/** Linha da agenda: feriado, compromisso, tarefa, lembrete ou conta. */
export function EntryRow({ entry: e, next, past }: { entry: Entry; next?: boolean; past?: boolean }) {
  const edit = editing(e);
  const text = (
    <>
      <span className={`block break-words ${e.done ? "text-soft line-through" : ""}`}>{e.title}{(edit || e.event) && <EditMark />}</span>
      <span className="block text-sm text-soft">
        {next ? "A seguir" : !e.done && e.missed ? MISSED[e.missed] : past && e.done === false ? "Já passou, sem concluir" : e.note}
        {e.endTime && `, até ${e.endTime}`}
      </span>
    </>
  );
  return (
    <li>
      <SwipeRow right={e.done === null ? undefined : { label: e.done ? "Reabrir" : "Concluir", action: toggleAction(e), done: !e.done }}>
      <div className="flex items-center gap-4 bg-ground py-3">
      <span className={`w-14 shrink-0 font-display tabular-nums ${e.time ? "text-lg" : "text-sm"} ${next ? "text-accent" : past || e.done || !e.time ? "text-soft" : ""}`}>
        {e.time ?? "No dia"}
      </span>
      {!isRoutine(e) && <span aria-hidden className={`w-1 shrink-0 self-stretch rounded-full ${entryColor(e)} ${next ? "breathe" : ""}`} />}
      {e.event ? (
        <FormSheet title="Editar compromisso" trigger={text} triggerClassName="min-w-0 flex-1 text-left" action={act("saveEvent", e.id)}
          remove={{ action: act("archiveItem", "events", e.id, true), confirm: e.event.repeat === "nenhuma" ? undefined : "Apagar este compromisso de todas as datas?" }}>
          <EventFields event={e.event} date={e.date} />
        </FormSheet>
      ) : e.done === null ? (
        <div className={`min-w-0 flex-1 ${e.dayOff ? "text-danger" : ""}`}>{text}</div>
      ) : (
        <>
          {edit ? <FormSheet title={edit.title} trigger={text} triggerClassName="min-w-0 flex-1 text-left" action={edit.action} remove={edit.remove}
            extra={e.reminder && !e.done && <ActionButton className="btn border border-line" action={act("answerEntry", "lembrete", e.id, e.date, e.missed ? null : "nao")}>{e.missed ? "Voltar a ter nesse dia" : "Não tem nesse dia"}</ActionButton>}>{edit.fields}</FormSheet>
            : e.href ? <Link href={e.href} className="min-w-0 flex-1">{text}</Link> : <div className="min-w-0 flex-1">{text}</div>}
          <CheckToggle checked={Boolean(e.done)} label={`${e.kind === "conta" ? "Marcar como paga" : "Concluir"}: ${e.title}`} action={toggleAction(e)} />
        </>
      )}
      </div>
      </SwipeRow>
    </li>
  );
}
