"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { sendCommand } from "@/lib/actions/computers";
import type { Command } from "@/lib/computers";

const BUTTONS: { command: Command; label: string; ask?: string }[] = [
  { command: "bloquear", label: "Bloquear" },
  { command: "suspender", label: "Suspender", ask: "Suspender o computador? Suspenso, ele não recebe mais pedidos daqui." },
  { command: "desligar", label: "Desligar", ask: "Desligar o computador? O que não foi salvo pode ser perdido." },
  { command: "pausar", label: "Pausar música" },
  { command: "tocar", label: "Tocar música" },
  { command: "fechar_jogo", label: "Fechar o jogo", ask: "Fechar o jogo que está aberto?" },
];

/** Os botões de um computador. Com ele fora do ar, ficam desligados: o pedido não chegaria. */
export function ComputerControls({ device, online }: { device: string; online: boolean }) {
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const send = (command: Command, text = "") => startTransition(async () => {
    navigator.vibrate?.(12);
    const result = await sendCommand(device, command, text).catch(() => ({ error: "Sem internet." }));
    setStatus(result.error ?? "Pedido enviado.");
    if (!result.error && command === "falar") setMessage("");
  });

  return (
    <div className="mt-3">
      <div className="grid grid-cols-3 gap-2">
        {BUTTONS.map(({ command, label, ask }) => (
          <button key={command} type="button" disabled={!online || pending} className="btn press border border-line text-sm disabled:opacity-40"
            onClick={() => { if (!ask || window.confirm(ask)) send(command); }}>
            {label}
          </button>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); send("falar", message); }}>
        <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} aria-label="O que o computador deve falar" placeholder="Falar no computador…" className="min-w-0 flex-1" />
        <button type="submit" disabled={!online || pending || !message.trim()} className="btn press border border-line text-sm disabled:opacity-40">Falar</button>
      </form>
      <p role="status" className="mt-1 min-h-5 text-sm text-soft">{status}</p>
    </div>
  );
}

/** Atualiza a tela sozinha enquanto ela está à vista. */
export function Refresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
