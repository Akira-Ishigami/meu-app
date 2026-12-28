import { expect, it } from "vitest";
import { connectorUrl, sealKey } from "@/lib/claude-account";
import { gmailUrl, purchase, sortEmails, urgentEmail, type Email } from "@/lib/emails";

const today = "2026-12-28";
const mail = (id: string, more: Partial<Email>): Email =>
  ({ id, message_id: id, category: "outros", sender: "", title: id, summary: "", received_on: "2026-12-20", due_date: null, important: false, ...more });

it("põe o importante com prazo perto primeiro e o vencido por último", () => {
  const list = [
    mail("vencido", { due_date: "2026-12-27", important: true }), mail("antigo", { received_on: "2026-12-10" }), mail("novo", {}),
    mail("longe", { due_date: "2027-02-14", important: true }), mail("perto", { due_date: "2027-01-11", important: true }),
  ];
  expect(sortEmails(list, today).map((e) => e.id)).toEqual(["perto", "longe", "novo", "antigo", "vencido"]);
  expect(urgentEmail(list, today)?.id).toBe("perto");
  expect(urgentEmail([list[0], list[2]], today)).toBeUndefined();
});

it("prazo de hoje ainda vale", () => {
  expect(urgentEmail([mail("hoje", { due_date: today, important: true })], today)?.id).toBe("hoje");
});

it("monta os endereços do Gmail e do Claude", () => {
  expect(gmailUrl("1a25217c1c573b34")).toBe("https://mail.google.com/mail/u/0/#all/1a25217c1c573b34");
  const url = new URL(connectorUrl("https://app.exemplo.com/api/mcp"));
  expect(url.origin + url.pathname).toBe("https://claude.ai/customize/connectors");
  expect(Object.fromEntries(url.searchParams)).toEqual({ modal: "add-custom-connector", connectorName: "Meu Dia", connectorUrl: "https://app.exemplo.com/api/mcp" });
});

it("guarda a chave cifrada, só com o final legível", () => {
  process.env.LOCK_SECRET = "x".repeat(64);
  const saved = sealKey("sk-ant-api03-abcdefghijklmnopqrstWXYZ");
  expect(saved.key_end).toBe("WXYZ");
  expect(saved.api_key).not.toContain("sk-ant");
});

it("separa o valor da compra", () => {
  expect(purchase("R$ 189,90 em Valorant")).toEqual({ cents: 18990, what: "Valorant" });
  expect(purchase("Compra de R$ 1.250,00")).toEqual({ cents: 125000, what: "Compra" });
  expect(purchase("Recibo da Steam")).toEqual({ cents: null, what: "Recibo da Steam" });
});
