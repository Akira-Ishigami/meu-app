"use client";

import { useSyncExternalStore } from "react";
import { formatMonthName, formatWeekday, nowLocal } from "@/lib/dates";

const subscribe = (update: () => void) => {
  const timer = setInterval(update, 1000);
  return () => clearInterval(timer);
};
const snapshot = () => { const { date, time } = nowLocal(); return `${date} ${time}`; };

/** Data e hora de Porto Velho, atualizadas a cada minuto. Vazio no servidor, para não divergir do navegador. */
export function useNow() {
  const [date, time] = useSyncExternalStore(subscribe, snapshot, () => "").split(" ");
  return date ? { date, time } : null;
}

/** Tela de descanso: só a data e a hora, sem nada pessoal. Qualquer toque volta ao app. */
export function RestScreen({ onWake }: { onWake: () => void }) {
  const now = useNow();
  return (
    <button type="button" autoFocus onClick={onWake} className="rest-screen">
      {now && (
        <span className="rest-drift grid justify-items-center">
          <span className="rest-weekday first-letter:uppercase">{formatWeekday(now.date)}</span>
          <span className="rest-day">{Number(now.date.slice(8))}</span>
          <span className="rest-month">{formatMonthName(now.date)}</span>
          <span className="mt-8 font-display text-3xl text-soft tabular-nums">{now.time}</span>
        </span>
      )}
      <span className="absolute inset-x-0 bottom-[calc(2rem+env(safe-area-inset-bottom))] text-center text-sm text-soft">Toque para voltar</span>
    </button>
  );
}
