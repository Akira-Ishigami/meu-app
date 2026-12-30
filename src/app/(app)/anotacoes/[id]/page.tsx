import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotebookPage } from "@/components/notebook";
import { WRITTEN } from "@/lib/bible";
import { requireUser, unwrap } from "@/lib/supabase/server";
import type { Note } from "@/lib/types";

export const metadata: Metadata = { title: "Anotação" };

export default async function NotePage({ params }: PageProps<"/anotacoes/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await requireUser();
  const [noteResult, orderResult] = await Promise.all([
    supabase.from("notes").select("id, title, content, tags, photo_id, archived_at, updated_at").eq("id", id).maybeSingle<Note>(),
    // Ordem de criação, como em um caderno: a folha não muda de lugar ao ser editada.
    supabase.from("notes").select("id").or(WRITTEN).is("archived_at", null).order("created_at").limit(1000),
  ]);
  const note = unwrap(noteResult);
  if (!note) notFound();
  const ids = (unwrap(orderResult) ?? []).map((n) => n.id as string);
  const index = ids.indexOf(id);
  return (
    <NotebookPage key={id} note={note} page={index + 1} total={ids.length}
      previous={index > 0 ? ids[index - 1] : undefined} next={index >= 0 ? ids[index + 1] : undefined} />
  );
}
