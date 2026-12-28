export const TIME_ZONE = "America/Porto_Velho";

// Criar o formatador é caro no celular, e a hora é lida a cada segundo.
const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Data (AAAA-MM-DD) e hora (HH:MM) atuais em Porto Velho. */
export function nowLocal(now = new Date()): { date: string; time: string } {
  const parts = Object.fromEntries(
    clock.formatToParts(now).map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

// Datas puras são tratadas em UTC para não sofrer com o fuso do servidor.
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const diffDays = (from: string, to: string) =>
  Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);

export const weekday = (date: string) => toUtc(date).getUTCDay();

export function daysInMonth(date: string): number {
  const d = toUtc(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: "UTC" }).format(toUtc(date));

export const formatWeekday = (date: string) => format(date, { weekday: "long" });
export const formatDayMonth = (date: string) => format(date, { day: "numeric", month: "long" });

export function formatRelative(date: string, today: string): string {
  const diff = diffDays(today, date);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Amanhã";
  if (diff === -1) return "Ontem";
  // Na virada do ano, "1 de jan." já diz tudo.
  const sameYear = date.slice(0, 4) === today.slice(0, 4) || Math.abs(diff) <= 60;
  return format(date, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export const formatTimestamp = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

/** "07:30:00" do Postgres vira "07:30". */
export const hhmm = (time: string) => time.slice(0, 5);

export const formatMonthName = (date: string) => format(date, { month: "long" });
export const formatMonth = (date: string) => format(date, { month: "long", year: "numeric" });
/** "28 dez" */
export const formatShort = (date: string) => format(date, { day: "numeric", month: "short" }).replace(" de ", " ").replace(".", "");
