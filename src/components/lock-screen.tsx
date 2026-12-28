"use client";

import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { useState, type FormEvent } from "react";
import { formatDayMonth, formatWeekday } from "@/lib/dates";
import { signOut } from "@/lib/actions/auth";
import { rememberKeys, rememberPassword, unlockWithKey, unlockWithPassword } from "@/lib/offline/local-lock";
import { flush, setOffline, useOutbox } from "@/lib/offline/outbox";
import { useNow } from "./rest-screen";
import { Field } from "./ui";

async function post(body: object) {
  const response = await fetch("/api/lock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

export function LockScreen({ hasPasskey, onUnlock }: { hasPasskey: boolean; onUnlock: () => void }) {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const now = useNow();
  const { offline } = useOutbox();

  /** Pergunta ao servidor; sem resposta dele, confere no próprio aparelho. */
  async function online(ask: () => Promise<unknown>, local: () => Promise<unknown>) {
    if (!navigator.onLine) return local();
    try {
      await ask();
      setOffline(false);
      void flush();
    } catch (e) {
      if (!(e instanceof TypeError)) throw e;
      setOffline(true);
      await local();
    }
  }

  async function attempt(run: () => Promise<unknown>) {
    setPending(true);
    setError(undefined);
    try {
      await run();
      onUnlock();
    } catch (e) {
      const { name, message } = e as Error;
      if (name === "NotAllowedError") setError("Biometria cancelada ou indisponível neste aparelho. Tente de novo ou use a senha.");
      else if (name === "Error" && message) setError(message);
      else setError("Não foi possível desbloquear. Verifique a conexão e tente de novo.");
    } finally {
      setPending(false);
    }
  }

  const withPasskey = () =>
    attempt(async () => {
      if (!browserSupportsWebAuthn()) throw new Error("Este navegador não aceita biometria. Use a senha.");
      await online(async () => {
        const optionsJSON = await post({ type: "options" });
        await post({ type: "passkey", response: await startAuthentication({ optionsJSON }) });
        rememberKeys(optionsJSON);
      }, unlockWithKey);
    });

  function withPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    attempt(() => online(async () => {
      await post({ type: "password", password });
      void rememberPassword(password).catch(console.error);
    }, () => unlockWithPassword(password)));
  }

  return (
    <div className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 px-6 py-10">
      <div>
        <h1 className="min-h-24 font-display text-5xl leading-none font-semibold tracking-tight">
          {now && <><span className="block first-letter:uppercase">{formatWeekday(now.date)}</span><span className="mt-2 block text-3xl text-accent">{formatDayMonth(now.date)}</span></>}
        </h1>
        <p className="mt-3 text-soft">Meu Dia está bloqueado para proteger suas informações.</p>
      </div>
      {hasPasskey && (
        <button type="button" className="btn btn-primary" onClick={withPasskey} disabled={pending}>
          Usar Face ID ou digital
        </button>
      )}
      <form onSubmit={withPassword} className="grid gap-4">
        <Field label="Senha">
          <input type="password" name="password" autoComplete="current-password" required />
        </Field>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <button className={`btn ${hasPasskey ? "border border-line" : "btn-primary"}`} disabled={pending}>
          Desbloquear com senha
        </button>
      </form>
      {!offline && (
        <form action={signOut} className="justify-self-center">
          <button className="btn btn-quiet text-sm">Sair da conta</button>
        </form>
      )}
    </div>
  );
}
