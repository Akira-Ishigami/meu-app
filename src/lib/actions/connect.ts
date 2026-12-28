"use server";

import { redirect } from "next/navigation";
import { isClaudeAddress } from "@/lib/claude-address";
import { requireUser } from "@/lib/supabase/server";

export async function answerConnection(authorizationId: string, approve: boolean) {
  const { oauth } = (await requireUser()).auth;
  const { data: details } = await oauth.getAuthorizationDetails(authorizationId);
  // Confere de novo no servidor: só o Claude pode ser autorizado.
  if (!details || !("redirect_uri" in details) || (approve && !isClaudeAddress(details.redirect_uri))) redirect("/configuracoes/claude?conexao=falhou");
  const { data, error } = await (approve ? oauth.approveAuthorization(authorizationId) : oauth.denyAuthorization(authorizationId));
  if (error || !data) {
    console.error("[conexao]", error?.message);
    redirect("/configuracoes/claude?conexao=falhou");
  }
  redirect(data.redirect_url);
}
