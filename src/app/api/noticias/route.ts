import { NextResponse } from "next/server";
import { loadNews } from "@/lib/news-data";
import { requireUser } from "@/lib/supabase/server";

/** Só os horários das notícias de Vilhena, para o sininho contar as novas. */
export async function GET() {
  await requireUser();
  const { news } = await loadNews();
  return NextResponse.json({ times: news.filter((n) => n.kind !== "regiao").map((n) => n.at) }, { headers: { "Cache-Control": "private, no-store" } });
}
