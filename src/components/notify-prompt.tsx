"use client";

import { useState, useSyncExternalStore } from "react";
import { notifyPermission } from "@/lib/notify";
import { enablePush } from "@/lib/push-client";
import { ICONS } from "@/lib/areas";
import { Icon } from "./icon";

const never = () => () => {};

/** Convite na tela Hoje, só enquanto este aparelho não respondeu se quer avisos. */
export function NotifyPrompt() {
  const status = useSyncExternalStore(never, notifyPermission, () => "sem");
  const [result, setResult] = useState<string>();
  if (status !== "default" && !result) return null;
  return (
    <section className="mt-6 flex items-center gap-4 rounded-2xl border border-accent-dim bg-surface p-4">
      <span className="text-accent"><Icon path={ICONS.notificacoes} /></span>
      <p className="min-w-0 flex-1" role="status">{result ?? "Os avisos ainda não estão ligados neste celular."}</p>
      {!result && (
        <button type="button" className="btn btn-primary" onClick={async () => {
          if ((await Notification.requestPermission()) !== "granted") return setResult("Avisos bloqueados. Para mudar, abra os Ajustes do celular, em Notificações.");
          setResult((await enablePush()) ? "Pronto. Os avisos chegam mesmo com o app fechado." : "Permissão dada, mas não deu para concluir. Abra o app de novo com internet.");
        }}>Ligar</button>
      )}
    </section>
  );
}
