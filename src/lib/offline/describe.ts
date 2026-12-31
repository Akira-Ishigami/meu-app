import type { ActionName } from "./registry";
import { formOf, noteArgs, type Queued } from "./outbox";

const FORMS: Partial<Record<ActionName, [string, field: string]>> = {
  saveTask: ["Tarefa", "title"], saveExpense: ["Gasto", "description"], saveIncome: ["Ganho", "description"], saveMove: ["Lançamento", "description"],
  saveWish: ["Desejo", "name"], saveBill: ["Conta", "name"], saveEvent: ["Agenda", "title"], savePlace: ["Guardei", "item"],
  saveList: ["Lista", "name"], saveItem: ["Item de lista", "text"], saveReminder: ["Lembrete", "title"],
};
const TOGGLES: Partial<Record<ActionName, [on: string, off: string]>> = {
  setTaskDone: ["Tarefa concluída", "Tarefa reaberta"], setReminderDone: ["Lembrete feito", "Lembrete desmarcado"],
  setItemDone: ["Item de lista marcado", "Item de lista desmarcado"], setBillPaid: ["Conta paga", "Pagamento desfeito"],
  setDayRead: ["Leitura feita", "Leitura desmarcada"], setVerseMarked: ["Versículo marcado", "Versículo desmarcado"],
  setPageMarked: ["Marca-página", "Marca-página retirado"],
  setReminderActive: ["Lembrete retomado", "Lembrete pausado"], archiveItem: ["Item arquivado", "Item restaurado"],
  archiveTask: ["Tarefa arquivada", "Tarefa restaurada"], archiveNote: ["Folha arquivada", "Folha restaurada"],
  archiveReminder: ["Lembrete arquivado", "Lembrete restaurado"],
  setRings: ["Atividade toca como despertador", "Atividade sem despertador"],
};
const OTHERS: Partial<Record<ActionName, string>> = {
  postponeTask: "Tarefa adiada", emailToTask: "E-mail virou tarefa", buyWish: "Compra de um desejo", undoBuyWish: "Compra desfeita", saveBudget: "Renda e limites",
  resetList: "Lista desmarcada", savePosition: "Onde você parou na Bíblia",
};

/** Diz em palavras o que está guardado esperando internet. */
export function describe(q: Queued): string {
  const form = FORMS[q.name];
  if (form) return `${form[0]}: ${formOf(q).get(form[1]) ?? ""}`;
  if (q.name === "saveNote") return `Folha: ${noteArgs(q)[1].title || noteArgs(q)[1].content.slice(0, 40)}`;
  if (q.name === "quickCapture") return `Tarefa: ${q.args[0]}`;
  if (q.name === "addListItems") return `Itens de lista: ${q.args[1]}`;
  if (q.name === "answerEntry") return q.args[3] === "esqueci" ? "Marcado como esquecido" : q.args[3] ? "Não vou fazer" : "Resposta desfeita";
  const toggle = TOGGLES[q.name];
  if (toggle) return toggle[q.args.findLast((a) => typeof a === "boolean") ? 0 : 1];
  return OTHERS[q.name] ?? "Alteração";
}
