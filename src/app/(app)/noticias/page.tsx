import type { Metadata } from "next";
import { NewsBoard } from "@/components/news-board";
import { Empty, PageHeader } from "@/components/ui";
import { formatRelative, nowLocal } from "@/lib/dates";
import { FEEDS } from "@/lib/news";
import { loadNews } from "@/lib/news-data";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notícias de Vilhena" };

export default async function NewsPage() {
  await requireUser();
  const { news, missing } = await loadNews();
  const today = nowLocal().date;
  const rows = news.map((n) => {
    const { date, time } = nowLocal(new Date(n.at));
    return { ...n, day: formatRelative(date, today), time };
  });
  return (
    <>
      <PageHeader title="Notícias" />
      {rows.length ? <NewsBoard rows={rows} /> : <Empty>Nenhum site de notícias respondeu agora. Tente de novo em alguns minutos.</Empty>}
      {rows.length > 0 && missing.length > 0 && <p className="mt-5 text-sm text-soft">Sem resposta agora: {missing.join(", ")}.</p>}
      <p className="mt-5 text-sm text-soft">Fontes: {FEEDS.map((f) => f.name).join(", ")}. O assunto é escolhido pelas palavras do título e pode errar. Tocar abre a notícia no site.</p>
    </>
  );
}
