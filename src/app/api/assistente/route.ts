import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { chatKey } from "@/lib/claude-account";
import { SYSTEM } from "@/lib/assistant/prompt";
import { assistantTools } from "@/lib/assistant/tools";
import { formatWeekday, nowLocal } from "@/lib/dates";
import { needsUnlock } from "@/lib/lock";
import { parsePhoto, savePhoto, type Photo } from "@/lib/photos";
import { supabaseEnv } from "@/lib/supabase/env";
import { getSession } from "@/lib/supabase/server";
import { unwrap } from "@/lib/supabase/unwrap";

export const maxDuration = 120;

const HISTORY = 20;
const HISTORY_PHOTOS = 2;

export type ChatEvent = { type: "text" | "action" | "error"; text: string } | { type: "done" };

const problem = (error: string, status: number) => Response.json({ error }, { status });

function describeError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "A chave da API do Claude não foi aceita. Troque em Conectar o Claude.";
  if (error instanceof Anthropic.RateLimitError) return "Muitas mensagens em pouco tempo. Espere um minuto e tente de novo.";
  if (error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.message)) return "Os créditos da API do Claude acabaram. Recarregue no Console da Anthropic.";
  return "Não consegui responder agora. Tente de novo em instantes.";
}

export async function POST(request: Request) {
  const session = await getSession();
  const jar = await cookies();
  if (!session || needsUnlock((name) => jar.get(name)?.value, session.userId)) return problem("Desbloqueie o app para continuar.", 401);
  const apiKey = await chatKey(session.supabase);
  if (!apiKey) return problem("A conversa ainda não foi ligada. Coloque a chave em Conectar o Claude.", 503);

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 8000) : "";
  const photo: Photo | null = body?.photo ? parsePhoto(body.photo) : null;
  if (body?.photo && !photo) return problem("Não foi possível usar esta foto. Tente outra.", 400);
  if (!text && !photo) return problem("Escreva uma mensagem ou envie uma foto.", 400);

  // Durante a resposta não dá para gravar cookies, então as ferramentas usam um cliente
  // com o token atual, sem renovação, para não perder a sessão.
  const { data: auth } = await session.supabase.auth.getSession();
  const token = auth.session?.access_token;
  if (!token) return problem("Sua sessão terminou. Entre de novo.", 401);
  const { url, key, db } = supabaseEnv();
  const supabase = createClient(url, key, { db, accessToken: async () => token });

  const history = (unwrap(await supabase.from("chat_messages").select("role, content, photo_id, actions")
    .is("archived_at", null).order("created_at", { ascending: false }).limit(HISTORY)) ?? []) as
    { role: "user" | "assistant"; content: string; photo_id: string | null; actions: string[] }[];
  const oldPhotoIds = history.flatMap((m) => m.photo_id ?? []).slice(0, HISTORY_PHOTOS);
  const oldPhotos = new Map<string, Photo>(
    oldPhotoIds.length
      ? (unwrap(await supabase.from("photos").select("id, mime, data").in("id", oldPhotoIds)) ?? []).map((p) => [p.id, p as Photo])
      : [],
  );

  const photoId = photo ? await savePhoto(supabase, photo) : null;
  unwrap(await supabase.from("chat_messages").insert({ role: "user", content: text, photo_id: photoId }));

  const image = (p: Photo): Anthropic.Beta.BetaImageBlockParam => ({
    type: "image", source: { type: "base64", media_type: p.mime, data: p.data },
  });
  // O que foi gravado vai na mensagem seguinte da pessoa, para o Claude não imitar o formato nas respostas.
  let saved = "";
  const messages: Anthropic.Beta.BetaMessageParam[] = history.reverse().map((m) => {
    const old = m.photo_id ? oldPhotos.get(m.photo_id) : undefined;
    const prefix = m.role === "user" ? saved : "";
    saved = m.role === "assistant" && m.actions.length ? `[O app gravou: ${m.actions.join("; ")}]\n` : "";
    return { role: m.role, content: [...(old ? [image(old)] : []), { type: "text" as const, text: prefix + (m.content || "(sem texto)") }] };
  });
  // O histórico cortado pode começar por uma resposta; a API exige começar pela pessoa.
  while (messages[0]?.role === "assistant") messages.shift();

  const now = nowLocal();
  messages.push({
    role: "user",
    content: [
      ...(photo ? [image(photo)] : []),
      { type: "text", text: `${saved}[Agora: ${formatWeekday(now.date)}, ${now.date}, ${now.time}]\n${text || "Enviei uma foto. Veja o que vale guardar."}` },
    ],
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const send = (event: ChatEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          open = false; // A pessoa saiu da tela; termina e grava mesmo assim.
        }
      };
      const actions: string[] = [];
      let answer = "";
      const sources = new Set<string>();
      const say = (part: string) => {
        answer += part;
        send({ type: "text", text: part });
      };

      try {
        const runner = new Anthropic({ apiKey }).beta.messages.toolRunner({
          model: "claude-opus-5-6",
          max_tokens: 16000,
          max_iterations: 10,
          output_config: { effort: "medium" },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          thread: false,
          // Instruções e ferramentas não mudam entre mensagens, então ficam em cache.
          system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
          tools: [
            ...assistantTools({
              supabase, today: now.date, photoId,
              onAction: (label) => { actions.push(label); send({ type: "action", text: label }); },
            }),
            // Roda nos servidores da Anthropic e é cobrada por busca, além dos tokens.
            {
              type: "web_search_20260318", name: "web_search", max_uses: 5, allowed_callers: ["direct"],
              user_location: { type: "approximate", city: "Vilhena", region: "Rondônia", country: "BR", timezone: "America/Porto_Velho" },
            },
          ],
          messages,
          stream: true,
        });
        for await (const turn of runner) {
          if (answer && !answer.endsWith("\n")) say("\n");
          for await (const event of turn) {
            if (event.type !== "content_block_delta") continue;
            if (event.delta.type === "text_delta") say(event.delta.text);
            else if (event.delta.type === "citations_delta" && event.delta.citation.type === "web_search_result_location") sources.add(event.delta.citation.url);
          }
          const message = await turn.finalMessage();
          const wantsTool = message.content.some((b) => b.type === "tool_use");
          if (message.stop_reason === "refusal") {
            say("Não posso ajudar com esse pedido.");
            break;
          }
          // Pedido de ferramenta cortado no meio não pode ser executado.
          if (wantsTool && message.stop_reason !== "tool_use") throw new Error(`ferramenta interrompida: ${message.stop_reason}`);
        }
        // Quem mostra resultado de pesquisa precisa mostrar de onde veio.
        if (sources.size) say(`\n\nFontes:\n${[...sources].join("\n")}`);
        if (!answer.trim()) say(actions.length ? "Pronto, gravei." : "Não consegui concluir. Pode repetir de outro jeito?");
      } catch (error) {
        console.error("[assistente]", error instanceof Error ? error.message : error);
        send({ type: "error", text: describeError(error) });
      }

      if (answer.trim() || actions.length) {
        const { error } = await supabase.from("chat_messages").insert({ role: "assistant", content: answer.trim(), actions });
        if (error) console.error("[assistente] conversa não gravada:", error.message);
      }
      send({ type: "done" });
      if (open) controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store" } });
}
