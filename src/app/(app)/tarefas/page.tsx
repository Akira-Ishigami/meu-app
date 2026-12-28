import type { Metadata } from "next";
import { NewTask, TaskItem } from "@/components/task-item";
import { Empty, Filters, List, PageHeader } from "@/components/ui";
import { nowLocal } from "@/lib/dates";
import { byDue } from "@/lib/queries";
import { requireUser, unwrap } from "@/lib/supabase/server";
import type { Task } from "@/lib/types";

export const metadata: Metadata = { title: "Tarefas" };

const STATUS: [string, string][] = [
  ["abertas", "Abertas"],
  ["em_andamento", "Em andamento"],
  ["concluidas", "Concluídas"],
  ["arquivadas", "Arquivadas"],
];
const PRIORITY: [string, string][] = [["todas", "Qualquer prioridade"], ["alta", "Alta"], ["media", "Média"], ["baixa", "Baixa"]];
const pick = (options: [string, string][], value: unknown) =>
  options.find(([v]) => v === value)?.[0] ?? options[0][0];

export default async function TasksPage({ searchParams }: PageProps<"/tarefas">) {
  const params = await searchParams;
  const status = pick(STATUS, params.status);
  const priority = pick(PRIORITY, params.prioridade);

  const supabase = await requireUser();
  let query = supabase.from("tasks").select("*").limit(300);
  if (status === "arquivadas") query = query.not("archived_at", "is", null).order("archived_at", { ascending: false });
  else {
    query = query.is("archived_at", null);
    if (status === "abertas") query = query.neq("status", "concluida").order("due_date", { nullsFirst: false });
    if (status === "em_andamento") query = query.eq("status", "em_andamento");
    if (status === "concluidas") query = query.eq("status", "concluida").order("completed_at", { ascending: false });
  }
  if (priority !== "todas") query = query.eq("priority", priority);
  const tasks = unwrap(await query.returns<Task[]>()) ?? [];
  if (status === "abertas" || status === "em_andamento") tasks.sort(byDue);

  const now = nowLocal();
  const base = { status, prioridade: priority };
  return (
    <>
      <PageHeader title="Tarefas"><NewTask /></PageHeader>
      <div className="mb-4 grid gap-1">
        <Filters options={STATUS} current={status} param="status" base={base} />
        <Filters options={PRIORITY} current={priority} param="prioridade" base={base} />
      </div>
      {tasks.length ? (
        <List>{tasks.map((t) => <TaskItem key={t.id} task={t} now={now} />)}</List>
      ) : (
        <Empty>Nenhuma tarefa aqui.</Empty>
      )}
    </>
  );
}
