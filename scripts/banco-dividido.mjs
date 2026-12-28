// Monta o app no esquema meu_dia de um projeto que já tem outro sistema, liberado para uma conta só.
// Uso: DATABASE_URL=... OWNER_ID=... node scripts/banco-dividido.mjs   (precisa do pacote pg)
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const DIR = new URL("../supabase/migrations/", import.meta.url);

export function sharedSql(ownerId) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ownerId ?? "")) throw new Error("OWNER_ID inválido.");
  // A trava de conta única vale para o projeto inteiro e barraria o outro sistema.
  const files = readdirSync(DIR).sort().filter((f) => f.endsWith(".sql") && !f.endsWith("_uma_conta.sql"));
  const body = files.map((f) => readFileSync(new URL(f, DIR), "utf8").replace(/\bpublic\./g, "meu_dia.")).join("\n");
  return `create schema meu_dia;
grant usage on schema meu_dia to anon, authenticated;
${body}
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'meu_dia' loop
    execute format('create policy so_a_dona on meu_dia.%I as restrictive for all to authenticated using ((select auth.uid()) = %L::uuid) with check ((select auth.uid()) = %L::uuid)', t, '${ownerId}', '${ownerId}');
  end loop;
end $$;`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    // Tudo ou nada: se algo falhar, o banco fica como estava.
    await client.query(`begin; ${sharedSql(process.env.OWNER_ID)}; commit;`);
    console.log("Pronto.");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}
