"use client";

import { platformAuthenticatorIsAvailable, startRegistration } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { finishPasskey, startPasskey } from "@/lib/actions/passkeys";

export function AddPasskey() {
  const [available, setAvailable] = useState<boolean>();
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    platformAuthenticatorIsAvailable().then(setAvailable, () => setAvailable(false));
  }, []);

  async function add() {
    setPending(true);
    setMessage(undefined);
    try {
      const { error } = await finishPasskey(await startRegistration({ optionsJSON: await startPasskey() }));
      setMessage(error ? { text: error, error: true } : { text: "Pronto. Este aparelho já pode desbloquear o app." });
    } catch (e) {
      const name = (e as Error).name;
      setMessage({
        error: true,
        text: name === "InvalidStateError" ? "Este aparelho já está cadastrado."
          : name === "NotAllowedError" ? "Cadastro cancelado. Tente de novo quando quiser."
          : "Não foi possível cadastrar este aparelho.",
      });
    } finally {
      setPending(false);
    }
  }

  if (available === false)
    return <p className="text-soft">Este aparelho ou navegador não oferece Face ID, digital ou PIN. A senha continua funcionando.</p>;
  return (
    <div className="grid justify-items-start gap-3">
      <button type="button" className="btn btn-primary" onClick={add} disabled={pending || !available}>
        {pending ? "Aguardando o aparelho..." : "Ativar neste aparelho"}
      </button>
      {message && <p role={message.error ? "alert" : "status"} className={message.error ? "text-danger" : "text-soft"}>{message.text}</p>}
    </div>
  );
}

export function LockNow() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-quiet border border-line"
      onClick={async () => {
        await fetch("/api/lock", { method: "DELETE" });
        router.push("/bloqueio");
      }}
    >
      Bloquear agora
    </button>
  );
}

export function ReplayIntro() {
  return (
    <button
      type="button"
      className="btn btn-quiet border border-line"
      onClick={() => {
        sessionStorage.removeItem("meu-dia-abertura");
        location.reload();
      }}
    >
      Ver abertura
    </button>
  );
}
