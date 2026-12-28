/** Rotina sugerida. Os horários podem ser trocados antes de salvar. */
export const ROUTINE = [
  { title: "Café da manhã", time: "07:00" },
  { title: "Beber água", time: "09:00" },
  { title: "Beber água", time: "11:00" },
  { title: "Almoçar", time: "12:00" },
  { title: "Beber água", time: "14:30" },
  { title: "Beber água", time: "16:30" },
  { title: "Jantar", time: "19:00" },
  { title: "Beber água", time: "20:30" },
  { title: "Leitura bíblica", time: "21:00", reading: true },
] as { title: string; time: string; reading?: boolean }[];
