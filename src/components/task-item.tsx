import { addDays, formatRelative, hhmm } from "@/lib/dates";
import { PRIORITY_LABEL, STATUS_LABEL, type Task } from "@/lib/types";
import { ActionButton, CheckToggle } from "./actions";
import { EditMark, FormSheet } from "./form-sheet";
import { SwipeRow } from "./swipe";
import { Field } from "./ui";
import { act } from "@/lib/offline/act";

export function TaskFields({ task }: { task?: Task }) {
  return (
    <>
      <Field label="Título">
        <input name="title" required maxLength={200} defaultValue={task?.title} autoFocus={!task} />
      </Field>
      <Field label="Detalhes">
        <textarea name="description" rows={3} defaultValue={task?.description} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Data">
          <input type="date" name="due_date" defaultValue={task?.due_date ?? ""} />
        </Field>
        <Field label="Horário">
          <input type="time" name="due_time" defaultValue={task?.due_time ? hhmm(task.due_time) : ""} />
        </Field>
        <Field label="Prioridade">
          <select name="priority" defaultValue={task?.priority ?? "media"}>
            {Object.entries(PRIORITY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select name="status" defaultValue={task?.status ?? "pendente"}>
            {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="rings" defaultChecked={task?.rings} className="size-5 accent-accent" />Tocar como despertador
      </label>
    </>
  );
}

export const NewTask = () => (
  <FormSheet title="Nova tarefa" trigger="Nova tarefa" action={act("saveTask", null)}>
    <TaskFields />
  </FormSheet>
);

export const isOverdue = (task: Task, now: { date: string; time: string }) =>
  task.status !== "concluida" &&
  task.due_date !== null &&
  (task.due_date < now.date ||
    (task.due_date === now.date && task.due_time !== null && hhmm(task.due_time) < now.time));

/** `brief` tira o botão Arquivar, para a tela Hoje ficar só com o que importa. */
export function TaskItem({ task, now, brief }: { task: Task; now: { date: string; time: string }; brief?: boolean }) {
  const isDone = task.status === "concluida";
  const overdue = isOverdue(task, now);
  const due = task.due_date &&
    formatRelative(task.due_date, now.date) + (task.due_time ? `, ${hhmm(task.due_time)}` : "");

  return (
    <li>
      <SwipeRow
        right={task.archived_at ? undefined : { label: isDone ? "Reabrir" : "Concluir", action: act("setTaskDone", task.id), done: !isDone }}
        left={task.archived_at || isDone ? undefined : { label: "Amanhã", action: act("postponeTask", task.id, addDays(now.date, 1)) }}
      >
      <div className="flex items-start gap-3 bg-ground py-3">
      {!task.archived_at && (
        <div className="pt-0.5">
          <CheckToggle checked={isDone} label={`Concluir: ${task.title}`} action={act("setTaskDone", task.id)} />
        </div>
      )}
      <FormSheet
        title="Editar tarefa"
        action={act("saveTask", task.id)}
        remove={task.archived_at ? undefined : { action: act("archiveTask", task.id, true) }}
        triggerClassName="min-w-0 flex-1 text-left"
        trigger={
          <>
            <span className={`block break-words ${isDone ? "text-soft line-through" : ""}`}>{task.title}<EditMark /></span>
            <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-soft">
              {due && <span className={overdue ? "text-danger" : ""}>{overdue ? `Atrasada: ${due}` : due}</span>}
              {task.priority !== "media" && (
                <span className={task.priority === "alta" ? "text-accent" : ""}>
                  Prioridade {PRIORITY_LABEL[task.priority].toLowerCase()}
                </span>
              )}
              {task.status === "em_andamento" && <span>Em andamento</span>}
            </span>
          </>
        }
      >
        <TaskFields task={task} />
      </FormSheet>
      {!brief && (
        <ActionButton action={act("archiveTask", task.id, !task.archived_at)}>
          {task.archived_at ? "Restaurar" : "Arquivar"}
        </ActionButton>
      )}
      </div>
      </SwipeRow>
    </li>
  );
}
