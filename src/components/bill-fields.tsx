import type { Bill } from "@/lib/finance";
import { CategorySelect, MoneyField } from "./money-fields";
import { Field } from "./ui";

export function BillFields({ bill }: { bill?: Bill }) {
  return (
    <>
      <Field label="Nome"><input name="name" required maxLength={200} placeholder="Luz, internet, aluguel" defaultValue={bill?.name} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <MoneyField name="amount_cents" label="Valor (R$)" cents={bill?.amount_cents} required />
        <Field label="Vence no dia"><input type="number" name="due_day" min={1} max={31} required defaultValue={bill?.due_day} /></Field>
      </div>
      <Field label="Categoria"><CategorySelect value={bill?.category ?? "contas"} /></Field>
    </>
  );
}
