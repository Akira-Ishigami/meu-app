"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COMMANDS } from "@/lib/computers";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const schema = z.object({ device: z.uuid(), command: z.enum(COMMANDS), message: z.string().trim().max(200) });

/** Deixa o pedido para o computador, que busca em poucos segundos. */
export async function sendCommand(device: string, command: string, message = ""): Promise<ActionResult> {
  const supabase = await requireUser();
  const parsed = schema.safeParse({ device, command, message });
  if (!parsed.success) return { error: "Pedido inválido." };
  if (parsed.data.command === "falar" && !parsed.data.message) return { error: "Escreva o que ele deve falar." };
  const { error } = await supabase.from("device_commands").insert({ device_id: parsed.data.device, command: parsed.data.command, message: parsed.data.message || null });
  if (error) console.error("[computadores]", error.message);
  revalidatePath("/computadores");
  return error ? { error: "Não foi possível enviar." } : {};
}
