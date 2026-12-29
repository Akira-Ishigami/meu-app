import { createClient } from "@supabase/supabase-js";
import { nowLocal } from "@/lib/dates";
import { buildCalendar, type CalendarFeed } from "@/lib/ics";
import { supabaseEnv } from "@/lib/supabase/env";

const text = (body: string, status: number) => new Response(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

/** Calendário assinado pelo iPhone. A chave do endereço só lê títulos e horários. */
export async function GET(request: Request, { params }: { params: Promise<{ chave: string }> }) {
  const chave = (await params).chave.replace(/\.ics$/, "");
  if (!/^[\w-]{43}$/.test(chave)) return text("Endereço inválido.", 404);
  const { url, key, db } = supabaseEnv();
  const today = nowLocal().date;
  const { data, error } = await createClient(url, key, { db, auth: { persistSession: false, autoRefreshToken: false } }).rpc("calendar_feed", { p_key: chave, p_on: today });
  if (error?.code === "28000") return text("Endereço desligado.", 404);
  if (error) {
    console.error("[calendario]", error.code, error.message);
    return text("Banco fora do ar.", 503);
  }
  return new Response(buildCalendar(data as CalendarFeed, today, { water: new URL(request.url).searchParams.has("agua") }), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="meu-dia.ics"', "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
