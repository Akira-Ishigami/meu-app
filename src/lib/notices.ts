import type { Category, Method } from "./finance";
import { parseMoney } from "./money";
import { normalizeSearch } from "./text";

/** O que o app entendeu de um aviso de banco. */
export type Reading = {
  status: "lancado" | "conferir" | "ignorado";
  reason: string;
  kind: "gasto" | "ganho";
  description: string;
  amount_cents: number | null;
  category: Category;
  method: Method;
};

export type Notice = Reading & { id: string; app: string; raw: string; happened_on: string; created_at: string };

const AMOUNT = /(?:R\$|BRL)\s*(\d[\d.]*(?:,\d{1,2})?)/gi;
// Valor que não é o da compra: "limite disponível R$ 900,00".
const NOT_PRICE = /(limite|saldo|disponivel|cashback|desconto|cupom)[^.!\n]{0,25}$/;

const DENIED = /negad|recusad|nao (foi )?(aprovad|autorizad|realizad|concluid)|nao (conseguimos|pode)|sem saldo|insuficiente/;
const LATER = /agendad|sera (debitad|cobrad)|vai vencer|vence (hoje|amanha|dia|em)|codigo de|token/;
const BACK = /estorn|reembols|devolu|devolvid|cancelad/;
const PROMO = /\b(ganhe|cupom|cupons|desconto|oferta|promocao|aproveite|economize|frete gratis|a partir de|emprestimo|parcele|antecipe|contrate|pre-?aprovad[oa])\b/;
const IN = /\b(voce recebeu|recebeu|recebid[oa]|deposito|caiu na (sua )?conta|entrou na (sua )?conta)\b/;
const OUT = /\b(compra|compras|pagamento|pagou|pago|paga|enviou|enviad[oa]|transferiu|transferencia|debito|saque|comprou|gastou)\b/;
const SURE = /\b(aprovad[oa]|autorizad[oa]|realizad[oa]|efetuad[oa]|concluid[oa]|confirmad[oa]|enviad[oa]|enviou|pagou|pago|paga|transferiu|comprou|gastou|voce fez|compra de r\$|compra no valor)\b/;

const CATEGORY_WORDS: [Category, RegExp][] = [
  ["alimentacao", /ifood|i food|rappi|restaurante|lanch|pizza|burger|hamburg|mc ?donald|subway|padaria|panificadora|cafe|cafeteria|sorvet|acai|churrasc|pastel|bar\b|delivery|marmit|doceria|confeitaria/],
  ["mercado", /mercado(?! ?(livre|pago))|supermerc|atacad|assai|hortifruti|acougue|mercearia|carrefour|irmaos goncalves|conveniencia/],
  ["transporte", /uber|\b99\b|99 ?app|99 ?pop|taxi|posto|combust|gasolina|ipiranga|shell|petrobras|estaciona|pedagio|oficina|auto ?pecas|borracharia|latam|gol linhas|azul linhas|rodoviaria/],
  ["saude", /farmacia|drogaria|droga|hospital|clinica|laboratorio|odonto|dentista|psicolog|pague menos|ultrafarma|academia|unimed/],
  ["contas", /energisa|energia|luz\b|agua\b|saneamento|caerd|internet|telefon|\bvivo\b|\bclaro\b|\btim\b|\boi\b|celular|boleto|recarga|seguro/],
  ["moradia", /aluguel|condominio|imobiliaria|construcao|material de construcao|moveis|leroy/],
  ["lazer", /netflix|spotify|cinema|disney|prime video|hbo|youtube|steam|playstation|xbox|nintendo|ingresso|hotel|airbnb|booking/],
  ["educacao", /escola|faculdade|universidade|curso|livraria|papelaria|udemy|alura/],
  ["compras", /mercado ?livre|amazon|shopee|shein|magalu|magazine|americanas|aliexpress|renner|riachuelo|havan|\bc&a\b|loja|calcados|boutique|apple|google|kabum/],
];

export const guessCategory = (text: string): Category =>
  CATEGORY_WORDS.find(([, words]) => words.test(normalizeSearch(text)))?.[0] ?? "outros";

// O nome acaba aqui: pontuação, data, hora, ou o começo de outra informação do aviso.
const NAME_END = /[!;\n|]|[.,:](?=\s|$)|\s[-–]\s|\s\(|\s+(?:para|pra|com|via|pelo|pela|usando|foi|dia|às|as|aprovad[oa]|realizad[oa]|efetuad[oa]|conclu[ií]d[oa]|confirmad[oa]|recebid[oa]|cart[aã]o|final|valor|(?:no|em|de)\s+(?:cr[eé]dito|d[eé]bito|cart[aã]o|valor|dia|\d)|\d{1,2}[/:h]\d{2})(?=\W|$)/i;
const NOT_NAME = /^(o |a |os |as |seu |sua |um |uma )*(cartao|credito|debito|conta|valor|pix|dia|fatura|compra|pagamento|transferencia|boleto|sucesso|voce|app|aplicativo|final|r\$|parcelas?|hoje)\b/;

// "Se não foi você, cancele" e "nunca informe seu código" não falam do que aconteceu.
const ADVICE = /(?<=^|[.!?\n])\s*(?:(?:se|caso)\s[^.!?\n]*(?:não|nao|desconhe)|(?:nunca|não|nao)\s+(?:informe|compartilhe|passe|forneça))[^.!?\n]*[.!?]?/gi;

/** E-mail traz rodapé, dicas e avisos de segurança: fica só o trecho em volta do valor da compra. */
export function focusNotice(full: string): string {
  const text = full.replace(ADVICE, "").replace(/\s*\n\s*/g, "\n");
  if (text.length <= 500) return text;
  const near = (at: number) => text.slice(Math.max(0, at - 220), at + 220);
  const spots = [...text.matchAll(AMOUNT)].map((m) => near(m.index));
  return spots.find((s) => { const p = normalizeSearch(s); return (OUT.test(p) || IN.test(p)) && !PROMO.test(p); }) ?? spots[0] ?? text.slice(0, 500);
}

// "Estabelecimento: MERCADO SILVA", como nos e-mails.
const LABELED = /(?:^|\n)\s*(?:estabelecimento|loja|local da compra|favorecido)\s*(?::|\n)\s*([^\n]{2,100})/i;

function findName(text: string, kind: Reading["kind"]): string {
  const word = kind === "ganho" ? "de|do|da" : "em|no\\(a\\)|na\\(o\\)|no|na|para|pra|a|ao|à";
  for (const match of text.matchAll(new RegExp(`(?:^|\\s)(?:${word})\\s+(?=[\\p{L}\\d*])`, "giu"))) {
    const rest = text.slice(match.index + match[0].length);
    if (!/^\p{L}|^99/u.test(rest) || NOT_NAME.test(normalizeSearch(rest))) continue;
    const name = tidy(rest.slice(0, rest.search(NAME_END) + 1 ? rest.search(NAME_END) : undefined));
    if (name.length > 1) return name;
  }
  return "";
}

/** "MERCADO  SILVA" vira "Mercado Silva"; nome já escrito direito fica como está. */
function tidy(name: string): string {
  const clean = name.replace(/\s+/g, " ").replace(/^[\s*.-]+|[\s*.,-]+$/g, "").slice(0, 100);
  return clean === clean.toUpperCase() ? clean.toLowerCase().replace(/(^|[\s*.-])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase()) : clean;
}

const nothing = (reason: string): Reading =>
  ({ status: "ignorado", reason, kind: "gasto", description: "", amount_cents: null, category: "outros", method: "pix" });

/** Lê o texto de um aviso de banco. Na dúvida, pede para conferir em vez de lançar errado. */
export function readNotice(full: string): Reading {
  const text = focusNotice(full);
  const plain = normalizeSearch(text);
  const found = [...text.matchAll(AMOUNT)].map((m) => ({ at: m.index, end: m.index + m[0].length, cents: parseMoney(m[1].replace(/\.$/, "")) }))
    .filter((m) => m.cents !== null);
  if (!found.length) return nothing("Sem valor em reais.");
  if (DENIED.test(plain)) return nothing("Compra não aprovada.");
  if (LATER.test(plain)) return nothing("Ainda não aconteceu.");
  if (/fatura/.test(plain) && !/\bcompra/.test(plain)) return nothing("É sobre a fatura. As compras dela já entram uma por uma.");
  const price = found.find((m) => !NOT_PRICE.test(normalizeSearch(text.slice(0, m.at))));
  const sure = SURE.test(plain);
  if (!price || (PROMO.test(plain) && !(sure && !/pre-?aprovad/.test(plain)))) return nothing("Parece propaganda ou informação de saldo.");

  const back = BACK.test(plain);
  const spent = OUT.test(plain);
  const received = IN.test(plain);
  if (!back && !spent && !received) return nothing("Não fala de compra nem de pagamento.");
  const kind = back || received ? "ganho" : "gasto";
  // No estorno o texto fala da loja, como na compra.
  const from = back ? "gasto" : kind;
  const name = tidy(LABELED.exec(text)?.[1] ?? "") || findName(text.slice(price.end), from) || findName(text.slice(0, price.at), from);
  const description = back && name ? `Estorno ${name}` : name;
  const method: Method = /\bpix\b|transfer/.test(plain) ? "pix" : /debito|saque/.test(plain) ? "debito" : /compra|cartao|credito/.test(plain) ? "credito" : "pix";
  const status = back || (kind === "gasto" && !sure) ? "conferir" : "lancado";
  return {
    status, kind, method, amount_cents: price.cents,
    reason: back ? "Estorno ou cancelamento. Confira se a compra tinha entrado." : status === "conferir" ? "Não tenho certeza de que foi uma compra." : "",
    description: description || (/saque/.test(plain) ? "Saque" : kind === "ganho" ? (back ? "Estorno" : "Pix recebido") : method === "pix" ? "Pix enviado" : "Compra no cartão"),
    category: guessCategory(name || text),
  };
}

/** Pagamento por aproximação: o iPhone já entrega loja e valor separados. */
export function readPayment(store: string, amount: string): Reading {
  const cents = parseMoney(amount.replace(/BRL/i, ""));
  if (cents === null) return nothing("Sem valor em reais.");
  const description = tidy(store) || "Compra no cartão";
  return { status: "lancado", reason: "", kind: "gasto", description, amount_cents: cents, category: guessCategory(description), method: "credito" };
}
