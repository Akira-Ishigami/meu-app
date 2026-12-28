import { CATEGORIES, CATEGORY_LABEL, METHOD_LABEL, METHODS } from "@/lib/finance";
import { moneyInput } from "@/lib/money";
import { Field } from "./ui";

export const CategorySelect = ({ value }: { value: string }) => (
  <select name="category" defaultValue={value}>
    {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
  </select>
);

export const MethodSelect = ({ value = "pix" }: { value?: string }) => (
  <select name="method" defaultValue={value}>
    {METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
  </select>
);

export const MoneyField = ({ name, label, cents, required }: { name: string; label: string; cents?: number | null; required?: boolean }) => (
  <Field label={label}><input name={name} inputMode="decimal" placeholder="0,00" required={required} defaultValue={moneyInput(cents)} /></Field>
);
