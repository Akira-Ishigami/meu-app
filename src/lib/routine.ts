/** Rotina sugerida. Os horários podem ser trocados antes de salvar. A água tem a própria tela. */
export const ROUTINE = [
  { title: "Café da manhã", time: "07:00" },
  { title: "Almoçar", time: "12:00" },
  { title: "Jantar", time: "19:00" },
  { title: "Leitura bíblica", time: "21:00", reading: true },
] as { title: string; time: string; reading?: boolean }[];
