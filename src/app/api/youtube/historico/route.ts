import { z } from "zod";
import { requireUser, unwrap } from "@/lib/supabase/server";
import { MAX_SEEN } from "@/lib/youtube";
import type { Seen } from "@/lib/youtube-history";

const answer = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const seconds = z.number().int().min(0).max(1_000_000).optional();
const clip = z.object({
  id: z.string().regex(/^[\w-]{11}$/), title: z.string().min(1).max(300), note: z.string().max(300),
  cover: z.string().startsWith("https://").max(500).optional().catch(undefined), time: z.string().max(12).optional().catch(undefined),
});
const Body = clip.extend({ position: seconds, length: seconds, queue: z.array(clip).max(50).optional() });
/** Só os mais recentes levam a fila, que é grande. */
const WITH_QUEUE = 5;

type Row = { video_id: string; title: string; note: string; cover: string | null; time_label: string | null; position: number; length: number; seen_at: string };

export async function GET() {
  const supabase = await requireUser();
  const recent = (columns: string, limit: number) => supabase.from("video_history").select(columns).order("seen_at", { ascending: false }).limit(limit);
  const [rows, queues] = await Promise.all([
    recent("video_id, title, note, cover, time_label, position, length, seen_at", MAX_SEEN).returns<Row[]>(),
    recent("video_id, queue", WITH_QUEUE).returns<{ video_id: string; queue: Seen["queue"] }[]>(),
  ]);
  const queue = new Map((unwrap(queues) ?? []).map((q) => [q.video_id, q.queue]));
  return answer({ items: (unwrap(rows) ?? []).map((r): Seen => ({
    id: r.video_id, title: r.title, note: r.note, cover: r.cover ?? undefined, time: r.time_label ?? undefined, position: r.position, length: r.length, at: Date.parse(r.seen_at), queue: queue.get(r.video_id),
  })) });
}

/** Guarda o vídeo que começou ou onde ele está. O que não vier no pedido fica como estava. */
export async function POST(request: Request) {
  // Um site de fora não consegue mandar este cabeçalho sem permissão.
  if (request.headers.get("x-meu-dia") !== "1") return answer({ error: "Pedido inválido." }, 400);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return answer({ error: "Pedido inválido." }, 400);
  const supabase = await requireUser();
  const { id, time, ...rest } = body.data;
  const seen = new Date();
  const { error } = await supabase.from("video_history").upsert({ ...rest, video_id: id, time_label: time, seen_at: seen.toISOString() }, { onConflict: "user_id,video_id" });
  if (error) {
    console.error("[youtube] histórico", error);
    return answer({ error: "Não foi possível guardar." }, 502);
  }
  return answer({ at: seen.getTime() });
}
