import type { SupabaseClient } from "@supabase/supabase-js";

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
export const MAX_PHOTO_CHARS = 4_000_000;

export type Photo = { mime: "image/jpeg" | "image/png" | "image/webp"; data: string };

export function parsePhoto(value: unknown): Photo | null {
  if (typeof value !== "string" || value.length > MAX_PHOTO_CHARS) return null;
  const match = DATA_URL.exec(value);
  return match ? { mime: match[1] as Photo["mime"], data: match[2] } : null;
}

/** Grava a foto em base64 e devolve o id. */
export async function savePhoto(supabase: SupabaseClient, photo: Photo): Promise<string> {
  const { data, error } = await supabase.from("photos").insert(photo).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}
