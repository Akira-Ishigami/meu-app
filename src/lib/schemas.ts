import { z } from "zod";
import { CATEGORIES, METHODS } from "./finance";
import { parseMoney } from "./money";
import { TONE_NAMES } from "./sound";
import { parseTags } from "./text";

// Regras de entrada compartilhadas: formulários agora, servidor MCP na fase 2.
const emptyToNull = (value: unknown) => (value === "" || value === undefined ? null : value);

const title = z.string().trim().min(1, "Escreva um título.").max(200, "Título muito longo.");
const date = z.iso.date("Data inválida.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Informe um horário válido.");
const checkbox = z.preprocess((value) => value === "on", z.boolean());

export const taskSchema = z
  .object({
    title,
    description: z.string().trim(),
    priority: z.enum(["baixa", "media", "alta"]),
    status: z.enum(["pendente", "em_andamento", "concluida"]),
    due_date: z.preprocess(emptyToNull, date.nullable()),
    due_time: z.preprocess(emptyToNull, time.nullable()),
    rings: checkbox,
  })
  .refine((t) => !t.due_time || t.due_date, "Para usar horário, escolha também a data.")
  .refine((t) => !t.rings || t.due_time, "Para tocar como despertador, escolha data e horário.");

export const noteSchema = z
  .object({
    title: z.string().trim().max(200, "Título muito longo."),
    content: z.string().trim(),
    tags: z.string().transform(parseTags),
  })
  .refine((n) => n.title || n.content, "Escreva um título ou um texto.");

export const reminderSchema = z
  .object({
    title,
    details: z.string().trim(),
    kind: z.enum(["geral", "leitura_biblica"]),
    frequency: z.enum(["unica", "diaria", "semanal", "mensal"]),
    weekdays: z.array(z.coerce.number().int().min(0).max(6)),
    month_day: z.preprocess(
      emptyToNull,
      z.coerce.number().int().min(1, "Dia do mês inválido.").max(31, "Dia do mês inválido.").nullable(),
    ),
    time,
    start_date: date,
    end_date: z.preprocess(emptyToNull, date.nullable()),
    reading_plan_id: z.preprocess(emptyToNull, z.uuid().nullable()),
    rings: checkbox,
  })
  .refine((r) => r.frequency !== "semanal" || r.weekdays.length, "Escolha pelo menos um dia da semana.")
  .refine((r) => r.frequency !== "mensal" || r.month_day, "Informe o dia do mês.")
  .refine((r) => !r.end_date || r.end_date >= r.start_date, "O fim precisa ser depois do início.")
  // Descarta campos que não valem para a frequência escolhida.
  .transform((r) => ({
    ...r,
    weekdays: r.frequency === "semanal" ? r.weekdays : [],
    month_day: r.frequency === "mensal" ? r.month_day : null,
    end_date: r.frequency === "unica" ? null : r.end_date,
    reading_plan_id: r.kind === "leitura_biblica" ? r.reading_plan_id : null,
  }));

const money = z.string().transform((text, ctx) => {
  const cents = parseMoney(text);
  if (cents === null) ctx.addIssue({ code: "custom", message: "Informe um valor válido, como 25,90." });
  return cents ?? 0;
});
const moneyOrEmpty = z.string().trim().transform((text, ctx) => {
  if (!text) return null;
  const cents = parseMoney(text);
  if (cents === null) ctx.addIssue({ code: "custom", message: "Informe um valor válido, como 500,00." });
  return cents;
});

export const wishSchema = z.object({
  name: z.string().trim().min(1, "Escreva o que você quer comprar.").max(200, "Nome muito longo."),
  price_cents: moneyOrEmpty,
  category: z.enum(CATEGORIES),
  priority: z.enum(["baixa", "media", "alta"]),
  link: z.string().trim().max(2000, "Link muito longo.").transform((text, ctx) => {
    if (!text) return "";
    const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
    if (!URL.canParse(url) || !new URL(url).hostname.includes(".")) {
      ctx.addIssue({ code: "custom", message: "Confira o link da loja." });
      return "";
    }
    return new URL(url).href;
  }),
});

export const purchaseSchema = z.object({ amount_cents: money, method: z.enum(METHODS), bought_on: date });

export const expenseSchema = z.object({
  description: z.string().trim().min(1, "Escreva com o que foi o gasto.").max(200, "Descrição muito longa."),
  amount_cents: money,
  category: z.enum(CATEGORIES),
  method: z.enum(METHODS),
  spent_on: date,
});

export const incomeSchema = z.object({
  description: z.string().trim().min(1, "Escreva de onde veio.").max(200, "Descrição muito longa."),
  amount_cents: money,
  received_on: date,
});

export const billSchema = z.object({
  name: z.string().trim().min(1, "Escreva o nome da conta.").max(200, "Nome muito longo."),
  amount_cents: money,
  due_day: z.coerce.number().int().min(1, "Dia de vencimento inválido.").max(31, "Dia de vencimento inválido."),
  category: z.enum(CATEGORIES),
});

export const budgetSchema = z.object({
  income: moneyOrEmpty,
  limits: z.object(Object.fromEntries(CATEGORIES.map((c) => [c, moneyOrEmpty])) as Record<(typeof CATEGORIES)[number], typeof moneyOrEmpty>),
});

export const eventSchema = z
  .object({
    title,
    details: z.string().trim(),
    location: z.string().trim(),
    event_date: date,
    start_time: z.preprocess(emptyToNull, time.nullable()),
    end_time: z.preprocess(emptyToNull, time.nullable()),
    repeat: z.enum(["nenhuma", "semanal", "anual"]),
    category: z.enum(["compromisso", "evento", "aniversario"]),
    rings: checkbox,
  })
  .refine((e) => !e.rings || e.start_time, "Para tocar como despertador, escolha a hora em que começa.")
  .refine((e) => !e.end_time || (e.start_time && e.end_time > e.start_time), "O fim precisa ser depois do início.");

export const placeSchema = z.object({
  item: z.string().trim().min(1, "Escreva o que você guardou.").max(200, "Texto muito longo."),
  location: z.string().trim().min(1, "Escreva onde está.").max(500, "Texto muito longo."),
});

export const listSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome à lista.").max(100, "Nome muito longo."),
});

export const itemSchema = z.object({
  text: z.string().trim().min(1, "Escreva o item.").max(200, "Texto muito longo."),
});

export const alarmSchema = z.object({
  title,
  kind: z.enum(["acordar", "dormir", "geral"]),
  time,
  weekdays: z.array(z.coerce.number().int().min(0).max(6)),
  once_on: date.nullable(),
  math: checkbox,
  level: z.enum(["facil", "media", "dificil"]).default("media"),
  tone: z.enum(TONE_NAMES),
  // Salvar um despertador é querer que ele toque.
}).transform((a) => ({ ...a, active: true }));

export const sleepSchema = z.object({ dormir: time, acordar: time, quiet: checkbox })
  .refine((s) => s.dormir !== s.acordar, "A hora de dormir e a de acordar não podem ser iguais.");

export const notifySchema = z.object({
  tone: z.enum(TONE_NAMES),
  every_minutes: z.coerce.number().refine((n) => [5, 10, 15, 30].includes(n), "Escolha de quanto em quanto tempo lembrar."),
  tasks: checkbox,
  reminders: checkbox,
  reading: checkbox,
  show_title: checkbox,
  quiet_from: z.preprocess(emptyToNull, time.nullable()),
  quiet_to: z.preprocess(emptyToNull, time.nullable()),
  phrases: z.string().trim().max(4000, "Frases demais. Tire algumas."),
}).refine((n) => !n.quiet_from === !n.quiet_to, "No silêncio, preencha o começo e o fim.");
