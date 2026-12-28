"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieOptions, UNLOCK_COOKIE, unlockToken } from "@/lib/lock";
import { isOwner } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

export async function signIn(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error?.code === "invalid_credentials") return { error: "E-mail ou senha incorretos." };
  if (error) {
    console.error("[login]", error.code, error.message);
    return { error: "Não foi possível entrar agora. Tente de novo em instantes." };
  }
  if (!isOwner(data.user.id)) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "Esta conta não tem acesso a este app." };
  }
  (await cookies()).set(UNLOCK_COOKIE, unlockToken(data.user.id), cookieOptions);
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(UNLOCK_COOKIE);
  redirect("/login");
}
