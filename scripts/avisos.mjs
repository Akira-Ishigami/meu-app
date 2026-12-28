// Liga os avisos com o app fechado: cria as chaves e agenda o envio a cada minuto no banco.
// Uso: DATABASE_URL=... SITE_URL=https://seu-app node scripts/avisos.mjs   (precisa do pacote pg)
// Pode rodar de novo: as chaves dos aparelhos continuam e só o segredo do agendador muda.
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";

const webpush = createRequire(import.meta.url)("web-push");
const { default: pg } = await import("pg");
const site = new URL(process.env.SITE_URL ?? "").origin;
if (!site.startsWith("https://")) throw new Error("SITE_URL precisa começar com https://");

const secret = randomBytes(32).toString("base64url");
const keys = webpush.generateVAPIDKeys();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query("begin");
  await client.query("create extension if not exists pg_cron with schema pg_catalog");
  await client.query("create extension if not exists pg_net with schema extensions");
  await client.query(
    `insert into public.push_config (secret_hash, public_key, private_key) values ($1, $2, $3)
     on conflict (id) do update set secret_hash = excluded.secret_hash`,
    [createHash("sha256").update(secret).digest("hex"), keys.publicKey, keys.privateKey],
  );
  // Só chama o app quando algum aparelho liberou os avisos.
  await client.query("select cron.schedule($1, $2, $3)", ["meu-dia-avisos", "* * * * *",
    `select net.http_post(url := '${site}/api/avisos', headers := '{"Content-Type":"application/json","x-avisos":"${secret}"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 20000)
     where exists (select 1 from public.push_subscriptions where archived_at is null)`]);
  // O histórico do agendador cresce uma linha por minuto.
  await client.query("select cron.schedule($1, $2, $3)", ["meu-dia-avisos-limpeza", "17 7 * * *",
    "delete from cron.job_run_details where end_time < now() - interval '2 days'"]);
  await client.query("commit");
  console.log(`Avisos ligados para ${site}.`);
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
