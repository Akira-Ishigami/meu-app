import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { answerConnection } from "@/lib/actions/connect";
import { isClaudeAddress } from "@/lib/claude-address";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Conectar ao Claude" };

export default async function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  const { authorization_id: id } = await searchParams;
  const supabase = await requireUser();
  const { data } = typeof id === "string" ? await supabase.auth.oauth.getAuthorizationDetails(id) : { data: null };
  // Já autorizado antes: o Supabase devolve direto o endereço de volta.
  if (data && !("authorization_id" in data) && isClaudeAddress(data.redirect_url)) redirect(data.redirect_url);
  const valid = data && "authorization_id" in data && isClaudeAddress(data.redirect_uri) ? data : null;

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 px-6 py-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight">{valid ? "Conectar ao Claude?" : "Pedido não reconhecido"}</h1>
      {valid ? (
        <>
          <p>O Claude ({new URL(valid.redirect_uri).hostname}) vai poder ler e gravar sua agenda, tarefas, lembretes, ganhos, gastos, anotações, listas e onde você guardou as coisas.</p>
          <p className="text-soft">Só autorize se foi você que começou esta conexão agora. O bloqueio por Face ID ou senha não vale para o Claude.</p>
          <div className="grid gap-2">
            <form action={answerConnection.bind(null, valid.authorization_id, true)}><button className="btn btn-primary w-full">Autorizar</button></form>
            <form action={answerConnection.bind(null, valid.authorization_id, false)}><button className="btn btn-quiet w-full border border-line">Recusar</button></form>
          </div>
        </>
      ) : (
        <>
          <p className="text-soft">Este pedido venceu ou não veio do Claude. Comece a conexão de novo pelo Claude.</p>
          <Link href="/" className="btn border border-line">Voltar ao app</Link>
        </>
      )}
    </main>
  );
}
