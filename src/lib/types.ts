export type Priority = "baixa" | "media" | "alta";
export type TaskStatus = "pendente" | "em_andamento" | "concluida";
export type Frequency = "unica" | "diaria" | "semanal" | "mensal";
export type ReminderKind = "geral" | "leitura_biblica";

export type Task = {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  due_date: string | null;
  due_time: string | null;
  rings: boolean;
  /** Quantas vezes foi esquecida. */
  forgot: number;
  archived_at: string | null;
  updated_at: string;
};

export type Note = {
  id: string;
  title: string;
  content: string;
  tags: string[];
  photo_id: string | null;
  archived_at: string | null;
  updated_at: string;
};

export type Reminder = {
  id: string;
  title: string;
  details: string;
  kind: ReminderKind;
  frequency: Frequency;
  weekdays: number[];
  month_day: number | null;
  time: string;
  start_date: string;
  end_date: string | null;
  active: boolean;
  reading_plan_id: string | null;
  rings: boolean;
  archived_at: string | null;
  updated_at: string;
};

export type ReadingPlan = {
  id: string;
  name: string;
  start_date: string;
  archived_at: string | null;
};

export type ReadingDay = {
  id: string;
  day_number: number;
  passages: string;
  read_at: string | null;
};

export type ActionResult = { error?: string; /** Guardado no aparelho, esperando internet. */ queued?: boolean };

export const PRIORITY_LABEL: Record<Priority, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };
export const STATUS_LABEL: Record<TaskStatus, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  concluida: "Concluída",
};
