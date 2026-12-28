"use client";

import { useActionState, useEffect } from "react";
import { Field } from "@/components/ui";
import { signIn } from "@/lib/actions/auth";
import { forgetLock, holdPassword } from "@/lib/offline/local-lock";
import { forgetPages } from "@/lib/offline/pages";

export function LoginForm({ expired }: { expired: boolean }) {
  const [state, action, pending] = useActionState(signIn, {});
  // Sem sessão, nada pessoal continua guardado para abrir sem internet.
  useEffect(() => {
    forgetLock();
    void forgetPages();
  }, []);
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-8 px-6 py-10">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Meu Dia</h1>
      {expired && <p className="text-soft">Já se passaram 90 dias desde o último login. Entre de novo para continuar.</p>}
      <form action={action} onSubmit={(event) => void holdPassword(String(new FormData(event.currentTarget).get("password"))).catch(console.error)} className="grid gap-4">
        <Field label="E-mail"><input type="email" name="email" autoComplete="username" required /></Field>
        <Field label="Senha"><input type="password" name="password" autoComplete="current-password" required /></Field>
        {state.error && <p role="alert" className="text-danger">{state.error}</p>}
        <button className="btn btn-primary mt-2" disabled={pending}>{pending ? "Entrando..." : "Entrar"}</button>
      </form>
    </main>
  );
}
