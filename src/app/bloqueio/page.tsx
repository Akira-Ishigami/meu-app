import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/supabase/server";
import { ColdLock } from "./cold-lock";

export const metadata: Metadata = { title: "Bloqueado" };

export default async function LockPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const { count } = await session.supabase.from("passkeys").select("id", { count: "exact", head: true }).is("archived_at", null);
  return <ColdLock hasPasskey={Boolean(count)} />;
}
