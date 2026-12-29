"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_INSTALLMENTS, splitTotal, type Installment } from "@/lib/installments";
import { formatMoney, parseMoney } from "@/lib/money";
import { Field } from "./ui";

/** Escolha das parcelas. Mostra na hora quanto fica por mês. */
export function InstallmentField({ part, onChange }: { part?: Installment | null; onChange?: (count: number) => void }) {
  const was = part?.of ?? 1;
  const [count, setCount] = useState(was);
  const [total, setTotal] = useState<number | null>(null);
  const select = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const form = select.current?.form;
    const read = () => { const field = form?.elements.namedItem("amount_cents"); setTotal(field instanceof HTMLInputElement ? parseMoney(field.value) : null); };
    read();
    form?.addEventListener("input", read);
    return () => form?.removeEventListener("input", read);
  }, []);
  const parts = total && count > 1 ? splitTotal(total, count) : null;
  return (
    <div className="grid gap-2">
      <Field label="Parcelas">
        <select ref={select} name="installments" value={count} onChange={(e) => { setCount(Number(e.target.value)); onChange?.(Number(e.target.value)); }}>
          <option value={1}>À vista</option>
          {Array.from({ length: MAX_INSTALLMENTS - 1 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n} vezes</option>)}
        </select>
      </Field>
      {was === 1 && parts && (
        <p className="text-sm text-soft">{parts[0] === parts[1] ? `${count} vezes de ${formatMoney(parts[1])}` : `A primeira de ${formatMoney(parts[0])} e ${count - 1} de ${formatMoney(parts[1])}`}, uma por mês. A primeira cai na data abaixo: se só vem na próxima fatura, mude a data.</p>
      )}
      {was > 1 && <p className="text-sm text-soft">{count === was ? `Esta é a parcela ${part!.at} de ${was}. O valor e a data mudam só nela; o resto, na compra toda.` : count > 1 ? `O total da compra será dividido de novo, em ${count} vezes.` : "As parcelas voltam a ser um gasto só, no dia da primeira."}</p>}
    </div>
  );
}
