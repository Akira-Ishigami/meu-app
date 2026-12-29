"use client";

import { useState } from "react";
import { formatRelative } from "@/lib/dates";
import { CATEGORY_LABEL, METHOD_LABEL } from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import type { Move } from "@/lib/moves";
import { act } from "@/lib/offline/act";
import { ActionButton } from "./actions";
import { readInstallment } from "@/lib/installments";
import { FormSheet } from "./form-sheet";
import { InstallmentField } from "./installment-fields";
import { CategorySelect, MethodSelect, MoneyField } from "./money-fields";
import { PhotoInput } from "./photo-input";
import { Field } from "./ui";
import { Secret } from "./year-income";

export function MoveText({ move: m, today }: { move: Move; today: string }) {
  const part = m.kind === "gasto" ? readInstallment(m.description) : null;
  return (
    <>
      <span className="min-w-0">
        <span className="block truncate">{part?.name ?? m.description}</span>
        <span className="block text-sm text-soft">{formatRelative(m.day, today)}, {part && `parcela ${part.at} de ${part.of}, `}{m.kind === "gasto" ? `${CATEGORY_LABEL[m.category!]}, ${METHOD_LABEL[m.method!]}${m.photo_id ? ", com foto" : ""}` : "Ganho"}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2 tabular-nums"><span className={`h-2.5 w-2.5 rounded-sm ${m.kind === "ganho" ? "bg-earned" : "bg-spent"}`} /><span>{m.kind === "ganho" ? "+" : "−"} <Secret>{formatMoney(m.amount_cents)}</Secret></span></span>
    </>
  );
}

function MoveFields({ move: m }: { move: Move }) {
  const [kind, setKind] = useState(m.kind);
  const part = m.kind === "gasto" ? readInstallment(m.description) : null;
  const [count, setCount] = useState(part?.of ?? 1);
  // Dividindo de novo, valem o total e a data que a compra já tinha.
  const again = kind === "gasto" && part !== null && count !== part.of;
  return (
    <>
      <fieldset className="grid grid-cols-2 gap-1 rounded-xl bg-ground p-1">
        <legend className="sr-only">Tipo</legend>
        {([["gasto", "Gasto"], ["ganho", "Ganho"]] as const).map(([value, label]) => (
          <label key={value} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-accent ${kind === value ? "bg-raised font-medium" : "text-soft"}`}>
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />{label}
          </label>
        ))}
      </fieldset>
      {/* Como o gasto estava ao abrir. Vai também quando ele vira ganho. */}
      <input type="hidden" name="was" value={part?.of ?? 1} />
      <input type="hidden" name="at" value={part?.at ?? 1} />
      <div hidden={again}><MoneyField name="amount_cents" label={part && kind === "gasto" ? "Valor da parcela (R$)" : "Valor (R$)"} cents={m.amount_cents} required /></div>
      <Field label={kind === "ganho" ? "De onde veio" : "Com o que foi"}><input name="description" required maxLength={200} defaultValue={part?.name ?? m.description} /></Field>
      {kind === "gasto" && <InstallmentField part={part} onChange={setCount} />}
      {kind === "gasto" && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Categoria"><CategorySelect value={m.category ?? "outros"} /></Field>
          <Field label="Pagamento"><MethodSelect value={m.method ?? undefined} /></Field>
        </div>
      )}
      <div hidden={again}><Field label={!part && count > 1 && kind === "gasto" ? "Data da primeira parcela" : "Data"}><input type="date" name="day" required defaultValue={m.day} /></Field></div>
      {kind === "gasto" && !again && <PhotoInput label="Anexar comprovante" photoId={m.photo_id} />}
    </>
  );
}

/** Lançamento com as duas saídas para um erro: corrigir ou excluir. */
export function MoveRow({ move: m, today }: { move: Move; today: string }) {
  const part = m.kind === "gasto" ? readInstallment(m.description) : null;
  return (
    <li className="py-3">
      <FormSheet title={m.kind === "ganho" ? "Editar ganho" : "Editar gasto"} action={act("saveMove", m.kind, m.id)}
        triggerClassName="block w-full text-left"
        trigger={
          <>
            <span className="flex items-center justify-between gap-3"><MoveText move={m} today={today} /></span>
            <span className="mt-1 inline-flex min-h-9 items-center text-sm text-accent underline underline-offset-4">Editar</span>
          </>
        }>
        <MoveFields move={m} />
      </FormSheet>
      {/* Fica na mesma linha de Editar, sem tapar o toque nela. */}
      <span className="pointer-events-none -mt-10 flex justify-end *:pointer-events-auto">
        <ActionButton confirm={part ? `Excluir a compra "${part.name}"? As ${part.of} parcelas saem da lista e de todas as somas.` : `Excluir "${m.description}"? Sai da lista e de todas as somas.`} action={act("archiveItem", m.kind === "ganho" ? "incomes" : "expenses", m.id, true)}>Excluir</ActionButton>
      </span>
    </li>
  );
}
