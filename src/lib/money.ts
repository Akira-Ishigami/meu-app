export const formatMoney = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

/** "1.234,56", "R$ 12,5", "12.50" e "1.500" viram centavos. Inválido vira null. */
export function parseMoney(text: string): number | null {
  let value = text.replace(/R\$|\s/g, "");
  if (value.includes(",")) value = value.replace(/\./g, "").replace(",", ".");
  // Sem vírgula, ponto seguido de três dígitos é separador de milhar.
  else if (/^\d{1,3}(\.\d{3})+$/.test(value)) value = value.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  return cents > 0 && cents <= 2_000_000_000 ? cents : null;
}

export const moneyInput = (cents: number | null | undefined) =>
  cents ? (cents / 100).toFixed(2).replace(".", ",") : "";
