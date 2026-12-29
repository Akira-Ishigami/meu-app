"use client";

import { useState, useTransition } from "react";
import { createCalendarKey } from "@/lib/actions/calendar";
import { act } from "@/lib/offline/act";
import { ActionButton } from "./actions";
import { CopyText } from "./copy-text";

/** Gera o endereço que o app Calendário assina. */
export function OfflineCalendar({ host, active }: { host: string; active: boolean }) {
  const [key, setKey] = useState<string>();
  const [water, setWater] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const address = `${host}/api/calendario/${key}.ics${water ? "?agua=1" : ""}`;
  return (
    <div className="grid gap-3">
      {key ? (
        <>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={water} onChange={(e) => setWater(e.target.checked)} className="size-5 shrink-0 accent-accent" />Incluir os copos de água
          </label>
          <ol className="grid list-decimal gap-2 pl-5">
            <li>Toque em Abrir no Calendário e em Assinar.</li>
            <li>Deixe <strong>Remover Alertas</strong> desligado. É ele que faz o iPhone avisar.</li>
          </ol>
          <a href={`webcal://${address}`} className="btn btn-primary justify-self-start">Abrir no Calendário</a>
          <details>
            <summary className="flex min-h-11 items-center text-soft">Não abriu?</summary>
            <p className="mb-2 text-sm text-soft">Copie o endereço. No app Calendário, toque em Calendários, Adicionar Calendário, Adicionar Calendário de Assinatura e cole.</p>
            <CopyText text={`https://${address}`} label="Endereço do calendário" />
          </details>
          <p className="text-sm text-soft">O endereço não aparece de novo. Quem tiver ele vê os títulos e horários, então não compartilhe.</p>
        </>
      ) : (
        <button type="button" disabled={pending} className={`btn justify-self-start ${active ? "border border-line" : "btn-primary"}`} onClick={() => {
          if (active && !confirm("Gerar outro endereço? O calendário que você já assinou para de atualizar.")) return;
          start(async () => {
            const result = await createCalendarKey().catch(() => ({ key: undefined, error: "Não deu certo. Verifique a conexão e tente de novo." }));
            setKey(result.key);
            setError(result.error);
          });
        }}>{active ? "Gerar outro endereço" : "Ligar avisos sem internet"}</button>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {active && !key && <div className="-ml-3"><ActionButton confirm="Desligar? O calendário assinado para de atualizar. Apague também a assinatura no app Calendário." action={act("stopCalendar")}>Desligar</ActionButton></div>}
    </div>
  );
}
