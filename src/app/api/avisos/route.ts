import { createClient } from "@supabase/supabase-js";
import webpush, { WebPushError } from "web-push";
import { nowLocal } from "@/lib/dates";
import { publicUrl } from "@/lib/public-url";
import { isPushService, pushDue, pushPayload, pushTopic, pushWait, type PushPerson } from "@/lib/push";
import { supabaseEnv } from "@/lib/supabase/env";

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Chamado a cada minuto pelo agendador do banco: manda para o celular o que está na hora. */
export async function POST(request: Request) {
  const secret = request.headers.get("x-avisos") ?? "";
  if (secret.length < 20 || secret.length > 200) return reply({ error: "Falta a chave." }, 401);
  const { url, key, db } = supabaseEnv();
  const supabase = createClient(url, key, { db, auth: { persistSession: false, autoRefreshToken: false } });
  const now = nowLocal();
  const { data, error } = await supabase.rpc("push_load", { p_secret: secret, p_on: now.date });
  if (error) {
    if (error.code === "28000") return reply({ error: "Chave inválida." }, 401);
    console.error("[avisos]", error.code, error.message);
    return reply({ error: "Banco fora do ar." }, 503);
  }
  const { public_key: publicKey, private_key: privateKey, people } = data as { public_key: string; private_key: string; people: PushPerson[] };
  const vapidDetails = { subject: publicUrl(request), publicKey, privateKey };
  let [sent, failed] = [0, 0];

  for (const person of people) {
    const { data: computers } = await supabase.rpc("push_computers", { p_secret: secret, p_user: person.user_id });
    person.computers = (computers ?? []) as PushPerson["computers"];
    const due = pushDue(person, now);
    if (!due.length) continue;
    // Reserva antes de enviar: na dúvida, um aviso a menos em vez de dois iguais.
    const { data: claimed, error: problem } = await supabase.rpc("push_claim", { p_secret: secret, p_user: person.user_id, p_keys: due.map((d) => d.key) });
    if (problem) { console.error("[avisos]", problem.code, problem.message); failed++; continue; }
    const fresh = new Set(claimed as string[]);
    await Promise.all(due.filter((d) => fresh.has(d.key)).flatMap((push) =>
      person.devices.filter((d) => isPushService(d.endpoint)).map(async ({ endpoint, p256dh, auth }) => {
        try {
          await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, pushPayload(push, vapidDetails.subject), { vapidDetails, TTL: pushWait(push.tag), topic: pushTopic(push.tag), urgency: "high", timeout: 8000 });
          sent++;
        } catch (e) {
          failed++;
          const status = e instanceof WebPushError ? e.statusCode : 0;
          if (status === 404 || status === 410) await supabase.rpc("push_gone", { p_secret: secret, p_endpoint: endpoint });
          else console.error("[avisos]", new URL(endpoint).hostname, status || (e as Error).message, e instanceof WebPushError ? e.body.slice(0, 200) : "");
        }
      })));
  }
  return reply({ sent, failed });
}
