"use client";

import { LockScreen } from "@/components/lock-screen";

/** Tela de bloqueio ao abrir o app. */
export const ColdLock = ({ hasPasskey }: { hasPasskey: boolean }) => (
  <main>
    <LockScreen hasPasskey={hasPasskey} onUnlock={() => window.location.replace("/")} />
  </main>
);
