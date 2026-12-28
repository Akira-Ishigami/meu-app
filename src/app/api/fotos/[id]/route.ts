import { requireUser } from "@/lib/supabase/server";

export async function GET(_: Request, { params }: RouteContext<"/api/fotos/[id]">) {
  const supabase = await requireUser();
  const { data } = await supabase.from("photos").select("mime, data").eq("id", (await params).id).maybeSingle();
  if (!data) return new Response(null, { status: 404 });
  return new Response(Buffer.from(data.data, "base64"), {
    // Sem cache: com o app bloqueado, a foto não pode sobrar no navegador.
    headers: { "Content-Type": data.mime, "Cache-Control": "private, no-store" },
  });
}
