import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { AddPasskey, LockNow, ReplayIntro } from "@/components/security";
import { FormSheet } from "@/components/form-sheet";
import { Field, List, PageHeader, Section } from "@/components/ui";
import { signOut } from "@/lib/actions/auth";
import { setAppLock } from "@/lib/actions/lock";
import { removePasskey } from "@/lib/actions/passkeys";
import { claudeStatus } from "@/lib/claude-account";
import { formatTimestamp } from "@/lib/dates";
import { LOCK_COOKIE } from "@/lib/lock";
import { LOCK_AFTER_SECONDS, LOGIN_MAX_AGE_DAYS } from "@/lib/lock-config";
import { act } from "@/lib/offline/act";
import { loadName } from "@/lib/profile";
import { requireSession, unwrap } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Configurações" };

type Passkey = { id: string; device_name: string; created_at: string; last_used_at: string | null };

export default async function SettingsPage() {
  const { supabase, email } = await requireSession();
  const [name, claude] = await Promise.all([loadName(supabase), claudeStatus(supabase)]);
  const lockOn = (await cookies()).get(LOCK_COOKIE)?.value === "1";
  const keys = !lockOn ? [] : unwrap(
    await supabase.from("passkeys").select("id, device_name, created_at, last_used_at")
      .is("archived_at", null).order("created_at").returns<Passkey[]>(),
  ) ?? [];

  return (
    <>
      <PageHeader title="Configurações" />
      <Section title="Seu nome">
        <p className="mt-2 mb-3 text-soft">{name || "Sem nome ainda."}</p>
        <FormSheet title="Seu nome" trigger={name ? "Mudar nome" : "Colocar nome"} triggerClassName="btn border border-line" action={act("saveName")}>
          <Field label="Como o app chama você"><input name="full_name" maxLength={100} autoComplete="name" defaultValue={name} /></Field>
          <p className="text-sm text-soft">As saudações usam o nome completo, e as mensagens, só o primeiro.</p>
        </FormSheet>
      </Section>
      <Section title="Bloqueio do app">
        <p className="mt-2 mb-4 text-soft">
          {lockOn ? `Ligado neste aparelho. O app bloqueia após ${LOCK_AFTER_SECONDS / 60} minutos sem uso e pede Face ID, digital ou senha.`
            : "Desligado neste aparelho. Quem pegar o aparelho desbloqueado consegue abrir o app."}
        </p>
        {keys.length > 0 && (
          <div className="mb-4">
            <List>
              {keys.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p>{k.device_name}</p>
                    <p className="text-sm text-soft">
                      {k.last_used_at ? `Usado em ${formatTimestamp(k.last_used_at)}` : `Cadastrado em ${formatTimestamp(k.created_at)}`}
                    </p>
                  </div>
                  <span className="flex flex-wrap justify-end">
                    <ActionButton confirm="Remover a biometria deste aparelho?" action={removePasskey.bind(null, k.id)}>Remover</ActionButton>
                  </span>
                </li>
              ))}
            </List>
          </div>
        )}
        {lockOn && <AddPasskey />}
        <div className={lockOn ? "mt-3 -ml-3" : "-ml-3"}><ActionButton action={setAppLock.bind(null, !lockOn)}>{lockOn ? "Desligar bloqueio" : "Ligar bloqueio"}</ActionButton></div>
      </Section>
      <Section title="Claude">
        <p className="mt-2 mb-3 text-soft">{claude.seenAt ? "Conectado à sua assinatura." : "Ainda não conectado à sua assinatura."} {claude.chat ? "Conversa no app ligada." : "Conversa no app desligada."}</p>
        <Link href="/configuracoes/claude" className="btn border border-line">Conectar o Claude</Link>
      </Section>
      <Section title="Conta">
        <p className="mt-2 mb-4 break-words text-soft">{email}. O login completo é pedido a cada {LOGIN_MAX_AGE_DAYS} dias.</p>
        <div className="flex flex-wrap gap-2">
          {lockOn && <LockNow />}
          <ReplayIntro />
          <form action={signOut}><button className="btn btn-quiet border border-line">Sair da conta</button></form>
        </div>
      </Section>
    </>
  );
}
