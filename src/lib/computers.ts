export const COMMANDS = ["bloquear", "suspender", "desligar", "pausar", "tocar", "fechar_jogo", "falar"] as const;
export type Command = (typeof COMMANDS)[number];
export type EventKind = "ligou" | "desligou" | "suspendeu" | "voltou" | "desbloqueou" | "bloqueou";

export const EVENT_LABEL: Record<EventKind, string> = {
  ligou: "Ligou", desligou: "Desligou", suspendeu: "Suspendeu", voltou: "Voltou da suspensão", desbloqueou: "Desbloquearam", bloqueou: "Bloqueado",
};

/** O computador dá sinal a cada 5 segundos; três sinais perdidos e ele é dado como fora do ar. */
export const isOnline = (seenAt: string, now = Date.now(), last?: EventKind) =>
  now - Date.parse(seenAt) < 20_000 && last !== "desligou" && last !== "suspendeu";
