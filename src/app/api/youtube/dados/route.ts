import { requireUser } from "@/lib/supabase/server";
import { SHELVES, type Shelf } from "@/lib/youtube";
import { EndedError, readYouTube, YouTubeError } from "@/lib/youtube-account";

const answer = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Playlists, curtidos, inscrições e busca. Os códigos de acesso nunca saem do servidor. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const [shelf, id, page] = ["ver", "id", "pagina"].map((k) => searchParams.get(k) ?? "");
  const text = (searchParams.get("q") ?? "").trim().slice(0, 100);
  if (!SHELVES.includes(shelf as Shelf) || !/^[\w-]{0,64}$/.test(id) || !/^[\w-]{0,200}$/.test(page) || (["lista", "canal"].includes(shelf) && !id) || (shelf === "busca" && !text)) return answer({ error: "Pedido inválido." }, 400);
  const supabase = await requireUser();
  try {
    return answer(await readYouTube(supabase, shelf as Shelf, shelf === "busca" ? text : id, page));
  } catch (error) {
    if (error instanceof EndedError) return answer({ error: "A conexão com o YouTube terminou. Entre de novo.", ended: true }, 409);
    if (error instanceof YouTubeError) return answer({ error: error.message }, 502);
    console.error("[youtube]", error);
    return answer({ error: "O YouTube não respondeu. Tente de novo." }, 502);
  }
}
