import type { Entry } from "./agenda";
import { act, type Act } from "./offline/act";

/** Respostas a "Já fez?" além de "Feita". */
export type Answer = "esqueci" | "nao";
export type Asked = Pick<Entry, "id" | "date"> & { kind: "tarefa" | "lembrete" | "leitura" };
export const isAsked = <T extends { kind: Entry["kind"] }>(e: T): e is T & { kind: Asked["kind"] } => e.kind === "tarefa" || e.kind === "lembrete" || e.kind === "leitura";

export const answerAct = (i: Asked): Act => act("answerEntry", i.kind, i.id, i.date);
/** O que o app responde. */
export const REPLY: Record<Asked["kind"], Record<Answer, string>> = {
  tarefa: { esqueci: "Acontece. Passei para amanhã.", nao: "Tarefa arquivada." },
  lembrete: { esqueci: "Acontece. Hoje não cobro mais.", nao: "Certo, hoje não." },
  leitura: { esqueci: "Acontece. A leitura fica para quando der.", nao: "Certo. A leitura continua no plano." },
};
export const MISSED: Record<Answer, string> = { esqueci: "Você esqueceu", nao: "Ficou sem fazer" };
