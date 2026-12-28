import type { Entry } from "@/lib/agenda";

/** Uma cor por tipo, igual na grade e nas listas. A legenda segue esta ordem. */
const COLORS = {
  feriado: ["bg-kind-holiday", "Feriado"],
  compromisso: ["bg-kind-appointment", "Compromisso"],
  evento: ["bg-kind-event", "Evento"],
  aniversario: ["bg-kind-birthday", "Aniversário"],
  conta: ["bg-kind-bill", "Conta"],
  tarefa: ["bg-kind-task", "Tarefa"],
  data: ["bg-kind-date", "Data comemorativa"],
} as const;

export const ENTRY_LEGEND = Object.values(COLORS);

/** Rotina não tem cor: ela se repete todo dia e não ajuda a diferenciar um dia do outro. */
export const isRoutine = (e: Entry) => e.kind === "lembrete" || e.kind === "leitura";

export const entryColor = (e: Entry) =>
  e.kind === "lembrete" || e.kind === "leitura" ? "bg-line" : COLORS[e.kind === "compromisso" ? e.event!.category : e.kind][0];
