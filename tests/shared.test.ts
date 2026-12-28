// Monta o app ao lado de outro sistema e confere que um não alcança o outro.
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import { sharedSql } from "../scripts/banco-dividido.mjs";

const OWNER = "00000000-0000-0000-0000-00000000000a";
const OTHER = "00000000-0000-0000-0000-00000000000b";
let db: PGlite;
const as = (user: string) => db.exec(`reset role; select set_config('test.uid', '${user}', false); set role authenticated;`);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    create table public.profiles (id uuid primary key, nome text); insert into public.profiles values ('${OTHER}', 'outro sistema');
    insert into auth.users values ('${OWNER}'), ('${OTHER}');`);
  await db.exec(sharedSql(OWNER));
}, 60_000);

it("não cria nem muda nada em public", async () => {
  const { rows } = await db.query("select tablename from pg_tables where schemaname = 'public'");
  expect(rows).toEqual([{ tablename: "profiles" }]);
  expect((await db.query("select nome from public.profiles")).rows).toEqual([{ nome: "outro sistema" }]);
  expect((await db.query("select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'")).rows).toHaveLength(0);
  await db.exec("insert into auth.users values ('00000000-0000-0000-0000-00000000000c')");
});

it("só a dona lê e grava, inclusive pelas funções", async () => {
  await as(OWNER);
  await db.exec("insert into meu_dia.tasks (title) values ('minha'); insert into meu_dia.notes (title) values ('Reunião')");
  await db.exec("insert into meu_dia.wishes (name) values ('fone')");
  const { rows } = await db.query<{ id: string }>("select id from meu_dia.wishes");
  await db.query("select meu_dia.buy_wish($1, 1000, 'pix', '2026-12-28')", [rows[0].id]);
  expect((await db.query("select * from meu_dia.expenses")).rows).toHaveLength(1);
  await as(OTHER);
  expect((await db.query("select * from meu_dia.tasks")).rows).toHaveLength(0);
  await expect(db.exec("insert into meu_dia.tasks (title) values ('x')")).rejects.toThrow(/row-level security/);
});
