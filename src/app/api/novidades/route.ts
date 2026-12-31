import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { needsUnlock } from "@/lib/lock";
import { getSession } from "@/lib/supabase/server";

/**
 * Marca do que mudou por fora do app: uso do conector do Claude e aviso do banco vindo do iPhone.
 * Fica fora do proxy de propósito: a tela pergunta sozinha, e isso não pode adiar o bloqueio.
 */
export async function GET() {
  const session = await getSession();
  const store = await cookies();
  if (!session || needsUnlock((name) => store.get(name)?.value, session.userId)) return new NextResponse(null, { status: 401 });
  const { supabase } = session;
  const [claude, notice] = await Promise.all([
    supabase.from("claude_accounts").select("seen_at").maybeSingle<{ seen_at: string | null }>(),
    supabase.from("notices").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle<{ updated_at: string }>(),
  ]);
  if (claude.error || notice.error) return new NextResponse(null, { status: 503 });
  return NextResponse.json({ marca: `${claude.data?.seen_at} ${notice.data?.updated_at}` }, { headers: { "Cache-Control": "private, no-store" } });
}
