import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieOptions, loginExpired, needsUnlock } from "@/lib/lock";
import { supabaseEnv } from "./env";

export async function createClient() {
  const { url, key, db } = supabaseEnv();
  const store = await cookies();
  return createServerClient(url, key, {
    db,
    cookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Components não gravam cookies; o proxy já renova a sessão.
        }
      },
    },
  });
}

/** Sessão válida, mesmo com o app bloqueado. Só para as rotinas de desbloqueio. */
export async function getSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims || loginExpired(data.claims.amr)) return null;
  return { supabase, userId: data.claims.sub, email: data.claims.email ?? "" };
}

/** Sessão válida e, se o bloqueio estiver ligado, app desbloqueado. Usar em toda página e ação protegida. */
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  const store = await cookies();
  if (needsUnlock((name) => store.get(name)?.value, session.userId)) redirect("/bloqueio");
  return session;
}

export const requireUser = async () => (await requireSession()).supabase;

export { unwrap } from "./unwrap";
