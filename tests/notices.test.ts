import { expect, it } from "vitest";
import { readNotice, readPayment } from "@/lib/notices";

it.each([
  ["Compra no crédito aprovada\nCompra de R$ 45,90 APROVADA em MERCADO SILVA para o cartão com final 1234.", 4590, "Mercado Silva", "mercado", "credito"],
  ["Compra no débito aprovada\nCompra de R$ 1.220,00 em Loja do João. Saldo: R$ 90,00", 122000, "Loja do João", "compras", "debito"],
  ["Compra aprovada no cartão final 1234 - R$ 35,00 em POSTO IPIRANGA 28/12 às 10:30", 3500, "Posto Ipiranga", "transporte", "credito"],
  ["BANCO CARTOES: COMPRA APROVADA NO CARTAO FINAL 1234 EM 28/12/2026 10:30. VALOR DE R$ 35,00 NO(A) DROGARIA CENTRAL.", 3500, "Drogaria Central", "saude", "credito"],
  ["Pix enviado\nVocê enviou um Pix de R$ 50,00 para João da Silva", 5000, "João da Silva", "outros", "pix"],
  ["Você pagou R$ 23,50 a iFood", 2350, "iFood", "alimentacao", "pix"],
  ["Pagamento de boleto realizado\nR$ 187,33 para ENERGISA RONDONIA", 18733, "Energisa Rondonia", "contas", "pix"],
  ["Compra em IFOOD *BURGER aprovada, R$ 32,10. Limite disponível R$ 900,00", 3210, "Ifood *Burger", "alimentacao", "credito"],
  ["Limite disponível: R$ 900,00. Compra aprovada de R$\u00a012 em UBER", 1200, "Uber", "transporte", "credito"],
  ["Compra aprovada R$ 300,00 em 3x de R$ 100,00 em AMAZON.COM.BR.", 30000, "Amazon.Com.Br", "compras", "credito"],
])("lança: %s", (text, amount_cents, description, category, method) => {
  expect(readNotice(text)).toMatchObject({ status: "lancado", kind: "gasto", amount_cents, description, category, method });
});

it("reconhece dinheiro que entrou", () => {
  expect(readNotice("Pix recebido\nVocê recebeu um Pix de R$ 80,00 de Maria Souza.")).toMatchObject({ status: "lancado", kind: "ganho", amount_cents: 8000, description: "Maria Souza" });
  expect(readNotice("Transferência recebida: R$ 100,00")).toMatchObject({ status: "lancado", kind: "ganho", amount_cents: 10000, description: "Pix recebido" });
});

it.each([
  "Seu código de segurança é 123456",
  "Compra de R$ 99,00 em LOJA X não aprovada: limite insuficiente",
  "Compra negada: R$ 99,00 em LOJA X",
  "Sua fatura fechou em R$ 1.540,00 e vence dia 10",
  "Recebemos o pagamento da sua fatura de R$ 1.540,00",
  "Aproveite! Empréstimo de até R$ 5.000,00 para você",
  "Você tem um limite pré-aprovado de R$ 5.000,00",
  "Na sua próxima compra, ganhe R$ 20,00 de desconto",
  "Pix agendado de R$ 50,00 para João",
  "Seu saldo é R$ 100,00",
])("não lança: %s", (text) => expect(readNotice(text).status).toBe("ignorado"));

it("na dúvida, pede para conferir", () => {
  expect(readNotice("Estorno de R$ 45,90 em MERCADO SILVA")).toMatchObject({ status: "conferir", kind: "ganho", amount_cents: 4590, description: "Estorno Mercado Silva" });
  expect(readNotice("Compra R$ 12,00 em analise em PADARIA SOL")).toMatchObject({ status: "conferir", amount_cents: 1200 });
});

it("lê o pagamento por aproximação", () => {
  expect(readPayment("PADARIA SOL", "R$ 18,40")).toMatchObject({ status: "lancado", amount_cents: 1840, description: "Padaria Sol", category: "alimentacao", method: "credito" });
  expect(readPayment("X", "")).toMatchObject({ status: "ignorado" });
});

it("lê e-mail comprido só no trecho da compra", () => {
  const footer = "\n\nSe a compra não foi realizada por você, ela pode ser cancelada pelo app. Nunca informe seu código de segurança ou token. Aproveite nossas ofertas e o desconto na fatura.".repeat(4);
  const mail = "Olá,\n\nVeja os detalhes da sua compra aprovada no cartão de crédito.\n\nValor: R$ 45,90\nEstabelecimento: MERCADO SILVA\nData: 29/12/2026" + "\n".repeat(120) + footer;
  expect(readNotice(mail)).toMatchObject({ status: "lancado", kind: "gasto", amount_cents: 4590, description: "Mercado Silva", category: "mercado", method: "credito" });
  expect(readNotice("Sua compra não foi aprovada.\nValor: R$ 45,90\n" + "\n".repeat(120) + footer).status).toBe("ignorado");
});
it("o conselho de segurança não vira compra negada, mas a compra negada continua fora", () => {
  expect(readNotice("Compra aprovada de R$ 20,00 em PADARIA SOL. Se você não reconhece, cancele o cartão. Nunca informe seu token.")).toMatchObject({ status: "lancado", amount_cents: 2000, description: "Padaria Sol" });
  expect(readNotice("Compra não aprovada de R$ 20,00 em PADARIA SOL. Se não foi você, avise.").status).toBe("ignorado");
});
