"use server";

import { cookies } from "next/headers";
import { cookieOptions, LOCK_COOKIE, UNLOCK_COOKIE, unlockToken } from "@/lib/lock";
import { requireSession } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done } from "./shared";

/** Liga ou desliga o bloqueio só neste aparelho. Com ele ligado, só quem desbloqueou consegue desligar. */
export async function setAppLock(on: boolean): Promise<ActionResult> {
  const { userId } = await requireSession();
  const store = await cookies();
  store.set(UNLOCK_COOKIE, unlockToken(userId), cookieOptions);
  if (on === true) store.set(LOCK_COOKIE, "1", { ...cookieOptions, maxAge: 400 * 86_400 });
  else store.delete(LOCK_COOKIE);
  return done();
}
