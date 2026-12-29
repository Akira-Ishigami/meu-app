"use client";

import { useState, useTransition } from "react";
import { createCaptureKey, tryNotice } from "@/lib/actions/notices";
import { CATEGORY_LABEL, METHOD_LABEL } from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import type { Reading } from "@/lib/notices";
import { CopyText } from "./copy-text";
import { Field } from "./ui";

const FAILED = "Não deu certo. Verifique a conexão e tente de novo.";

export function CaptureKey({ active }: { active: boolean }) {
  const [key, setKey] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 grid gap-3">
      {key ? (
        <>
          <CopyText text={key} label="Chave do iPhone" />
          <p className="text-sm text-soft">Copie agora: ela não aparece de novo. Quem tiver a chave consegue mandar avisos para cá, mas não consegue ver nada.</p>
        </>
      ) : (
        <button type="button" disabled={pending} className={`btn justify-self-start ${active ? "border border-line" : "btn-primary"}`} onClick={() => {
          if (active && !confirm("Gerar outra chave? A anterior para de funcionar e você troca no app Atalhos.")) return;
          start(async () => {
            const result = await createCaptureKey().catch(() => ({ key: undefined, error: FAILED }));
            setKey(result.key);
            setError(result.error);
          });
        }}>{active ? "Gerar outra chave" : "Gerar chave"}</button>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div>
  );
}

const RESULT = { lancado: "Seria lançado sozinho", conferir: "Pediria para você conferir", ignorado: "Seria ignorado" };

export function TryNotice() {
  const [result, setResult] = useState<Reading>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form className="mt-3 grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      const text = String(new FormData(event.currentTarget).get("texto"));
      start(async () => {
        try {
          setResult(await tryNotice(text));
          setError(undefined);
        } catch {
          setError(FAILED);
        }
      });
    }}>
      <Field label="Texto do aviso"><textarea name="texto" rows={3} required maxLength={40000} defaultValue="Compra de R$ 45,90 APROVADA em MERCADO SILVA para o cartão com final 1234." /></Field>
      <button className="btn justify-self-start border border-line" disabled={pending}>Testar</button>
      <div aria-live="polite">
        {error && <p className="text-danger">{error}</p>}
        {result && (
          <div className="rounded-xl bg-surface p-4">
            <p className="font-medium">{RESULT[result.status]}</p>
            {result.reason && <p className="mt-1 text-soft">{result.reason}</p>}
            {result.amount_cents && (
              <p className="mt-1 text-soft">{result.kind === "gasto" ? "Gasto" : "Ganho"}: {result.description}, {formatMoney(result.amount_cents)}{result.kind === "gasto" && `, ${CATEGORY_LABEL[result.category]}, ${METHOD_LABEL[result.method]}`}</p>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
