import type { Metadata } from "next";
import { Chat, type ChatMessage } from "@/components/chat";
import { claudeStatus } from "@/lib/claude-account";
import { requireUser, unwrap } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Claude" };

type Row = { id: string; role: "user" | "assistant"; content: string; photo_id: string | null; actions: string[] };

export default async function AssistantPage({ searchParams }: PageProps<"/assistente">) {
  const { pergunta } = await searchParams;
  const supabase = await requireUser();
  const rows = unwrap(await supabase.from("chat_messages").select("id, role, content, photo_id, actions")
    .is("archived_at", null).order("created_at", { ascending: false }).limit(60).returns<Row[]>()) ?? [];
  const messages: ChatMessage[] = rows.reverse().map(({ photo_id, ...m }) => ({ ...m, photo: photo_id ? `/api/fotos/${photo_id}` : undefined }));
  const { chat: ready } = await claudeStatus(supabase);
  return <Chat initial={messages} question={typeof pergunta === "string" ? pergunta.slice(0, 500) : ""} ready={ready} />;
}
