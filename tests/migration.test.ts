// Aplica a migração em um Postgres local (PGlite) e confere RLS e permissões.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const TABLES = ["tasks", "notes", "reading_plans", "reading_plan_days", "reminders", "reminder_completions", "passkeys", "photos", "expenses", "incomes", "category_limits",
  "finance_settings", "bills", "bill_payments", "events", "places", "lists", "list_items", "chat_messages", "bible_places", "bible_marks", "wishes", "capture_keys", "notices", "profiles", "songs", "alarms", "notify_settings", "spotify_accounts", "youtube_accounts", "emails", "claude_accounts", "push_subscriptions", "calendar_keys", "video_history", "devices", "device_events", "device_commands"];
let db: PGlite;

const as = async (user: string) =>
  db.exec(`reset role; select set_config('test.uid', '${user}', false); set role authenticated;`);

beforeAll(async () => {
  db = new PGlite();
  // Imita o que o Supabase já traz pronto, inclusive as permissões padrão abertas.
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
}, 60_000);

it("isola os dados por usuário", async () => {
  await as(A);
  await db.exec("insert into tasks (title) values ('minha')");
  await as(B);
  expect((await db.query("select * from tasks")).rows).toHaveLength(0);
  expect((await db.query("update tasks set title = 'x' returning id")).rows).toHaveLength(0);
  await expect(db.exec(`insert into tasks (title, user_id) values ('x', '${A}')`)).rejects.toThrow(/row-level security/);
});

it("não deixa apagar nem acessar sem login", async () => {
  await as(A);
  for (const t of TABLES) await expect(db.exec(`delete from ${t}`)).rejects.toThrow(/permission denied/);
  await db.exec("reset role; set role anon;");
  for (const t of TABLES) await expect(db.exec(`select * from ${t}`)).rejects.toThrow(/permission denied/);
});

it("preenche e limpa completed_at", async () => {
  await as(A);
  const done = await db.query<{ completed_at: Date | null }>(
    "update tasks set status = 'concluida' returning completed_at");
  expect(done.rows[0].completed_at).not.toBeNull();
  const undone = await db.query<{ completed_at: Date | null }>(
    "update tasks set status = 'pendente' returning completed_at");
  expect(undone.rows[0].completed_at).toBeNull();
});

it("busca anotações sem acento, inclusive por etiqueta", async () => {
  await as(A);
  await db.exec("insert into notes (title, tags) values ('Reunião com João', '{Família}')");
  for (const q of ["reuniao", "joao", "familia"])
    expect((await db.query("select id from notes where search_text ilike $1", [`%${q}%`])).rows).toHaveLength(1);
});

it("valida lembretes e permite só um plano ativo", async () => {
  await as(A);
  await expect(db.exec("insert into reminders (title, frequency, time, start_date) values ('x','semanal','07:00','2027-01-01')")).rejects.toThrow(/check/);
  await db.exec("insert into reading_plans (name, start_date) values ('a','2027-01-01')");
  await expect(db.exec("insert into reading_plans (name, start_date) values ('b','2027-01-01')")).rejects.toThrow(/unique/);
});

it("pagar conta lança o gasto uma vez e desfazer o arquiva", async () => {
  await as(A);
  const { rows: [bill] } = await db.query<{ id: string }>(
    "insert into bills (name, amount_cents, due_day) values ('Luz', 18000, 10) returning id");
  const active = async () => (await db.query("select * from expenses where archived_at is null")).rows.length;
  const pay = (paid: boolean) => db.query("select set_bill_paid($1, '2027-01-01', $2, '2027-01-09')", [bill.id, paid]);
  await pay(true); await pay(true);
  expect(await active()).toBe(1);
  await pay(false); await pay(false);
  expect(await active()).toBe(0);
  await pay(true);
  expect(await active()).toBe(1);
  await as(B);
  await expect(pay(true)).rejects.toThrow(/não encontrada/);
});

it("não deixa usar foto de outra pessoa", async () => {
  await as(B);
  const { rows: [photo] } = await db.query<{ id: string }>(
    "insert into photos (mime, data) values ('image/jpeg', 'AAAA') returning id");
  await as(A);
  await expect(db.query("insert into places (item, location, photo_id) values ('x', 'y', $1)", [photo.id])).rejects.toThrow(/foreign key/);
});

it("soma ganhos e gastos por mês, só do próprio usuário", async () => {
  await as(B);
  await db.exec("insert into incomes (description, amount_cents, received_on) values ('x', 999, '2029-01-31')");
  await as(A);
  await db.exec(`insert into incomes (description, amount_cents, received_on) values ('Salário', 5000, '2029-01-31');
    insert into expenses (description, amount_cents, spent_on) values ('Pão', 300, '2029-02-01')`);
  const { rows } = await db.query("select month::text, earned::int, spent::int from month_totals('2029-01-01', '2029-03-01')");
  expect(rows).toEqual([
    { month: "2029-01-01", earned: 5000, spent: 0 }, { month: "2029-02-01", earned: 0, spent: 300 }, { month: "2029-03-01", earned: 0, spent: 0 }]);
});

it("comprar um desejo lança o gasto uma vez e desfazer o arquiva", async () => {
  await as(A);
  const { rows: [wish] } = await db.query<{ id: string }>("insert into wishes (name, price_cents, category) values ('Fone', 20000, 'lazer') returning id");
  const active = async () => (await db.query("select amount_cents, category, method, spent_on::text from expenses where description = 'Fone' and archived_at is null")).rows;
  const buy = () => db.query("select buy_wish($1, 18990, 'credito', '2027-01-09')", [wish.id]);
  await buy(); await buy();
  expect(await active()).toEqual([{ amount_cents: 18990, category: "lazer", method: "credito", spent_on: "2027-01-09" }]);
  await db.query("select undo_buy_wish($1)", [wish.id]); await db.query("select undo_buy_wish($1)", [wish.id]);
  expect(await active()).toEqual([]);
  await as(B);
  await expect(buy()).rejects.toThrow(/não encontrado/);
  await expect(db.query("select undo_buy_wish($1)", [wish.id])).rejects.toThrow(/não encontrado/);
});

it("busca lançamentos de qualquer época e soma por dia e categoria", async () => {
  await as(B);
  await db.exec("insert into expenses (description, amount_cents, spent_on) values ('Pão alheio', 1, '2030-05-02')");
  await as(A);
  await db.exec(`insert into expenses (description, amount_cents, category, spent_on) values
    ('Pão de queijo', 1000, 'alimentacao', '2030-05-02'), ('Feijão', 700, 'mercado', '2030-05-03'), ('Pão francês', 300, 'mercado', '2031-01-01');
    insert into incomes (description, amount_cents, received_on) values ('Venda de pão', 5000, '2030-05-02')`);
  const find = async (...args: unknown[]) => (await db.query<{ description: string; matches: number; earned: number; spent: number }>(
    "select description, matches::int, earned::int, spent::int from search_moves($1, $2, $3, $4, $5, $6) where day >= '2030-01-01'", args)).rows;
  expect((await find(null, null, "pao", "gastos", null, 200)).map((r) => r.description)).toEqual(["Pão francês", "Pão de queijo"]);
  expect((await find("2030-05-01", "2030-05-31", "PÃO", "tudo", null, 200))[0]).toMatchObject({ matches: 2, earned: 5000, spent: 1000 });
  expect((await find("2030-01-01", "2031-12-31", "", "tudo", "mercado", 1))).toEqual([{ description: "Pão francês", matches: 2, earned: 0, spent: 1000 }]);
  expect(await find(null, null, "%", "tudo", null, 200)).toEqual([]);
  expect((await db.query("select day::text, earned::int, spent::int from day_totals('2030-05-02', '2030-05-03')")).rows)
    .toEqual([{ day: "2030-05-02", earned: 5000, spent: 1000 }, { day: "2030-05-03", earned: 0, spent: 700 }]);
  expect((await db.query("select category, total::int from category_totals('2030-01-01', '2030-12-31')")).rows)
    .toEqual([{ category: "alimentacao", total: 1000 }, { category: "mercado", total: 700 }]);
});

it("aviso do banco vira gasto uma vez, só com a chave certa", async () => {
  await as(A);
  await db.query("insert into capture_keys (key_hash) values (encode(sha256(convert_to('chave-a', 'UTF8')), 'hex'))");
  await db.exec("insert into expenses (description, amount_cents, category, spent_on) values ('Mercado Silva', 100, 'lazer', '2032-01-01')");
  await db.exec("insert into bills (name, amount_cents, due_day) values ('Internet', 9990, 10)");
  const send = async (raw: string, amount: number, key = "chave-a", status = "lancado", description = "Mercado Silva") => {
    await db.exec("reset role; select set_config('test.uid', '', false); set role anon;");
    const { rows } = await db.query<{ status: string }>("select status, reason from capture_notice($1, 'Banco', $2, $3, '', 'gasto', $5, $4, 'mercado', 'credito', '2032-02-02')", [key, raw, status, amount, description]);
    await as(A);
    return rows[0].status;
  };
  await expect(send("x", 1, "errada")).rejects.toThrow(/chave inválida/);
  expect(await send("compra 1", 4590)).toBe("lancado");
  expect(await send("compra 1", 4590)).toBe("repetido");
  expect(await send("compra 2", 4590)).toBe("conferir");
  expect(await send("internet", 9990)).toBe("conferir");
  const spent = async () => (await db.query("select amount_cents, category, method, origin from expenses where spent_on = '2032-02-02' and archived_at is null order by created_at")).rows;
  // A categoria usada da última vez nesta loja vale mais que o palpite.
  expect(await spent()).toEqual([{ amount_cents: 4590, category: "lazer", method: "credito", origin: "aviso" }]);

  const { rows: [doubt] } = await db.query<{ id: string }>("select id from notices where raw = 'compra 2'");
  await as(B);
  expect((await db.query("select * from notices")).rows).toHaveLength(0);
  await expect(db.query("select resolve_notice($1, 'gasto')", [doubt.id])).rejects.toThrow(/não encontrado/);
  await as(A);
  await db.query("select resolve_notice($1, 'gasto')", [doubt.id]); await db.query("select resolve_notice($1, 'gasto')", [doubt.id]);
  expect(await spent()).toHaveLength(2);
  await expect(db.query("select * from capture_notice('chave-a', '', '', 'ignorado', '', 'gasto', '', null, 'outros', 'pix', '2032-02-02')")).rejects.toThrow(/permission denied/);
  await db.exec("update capture_keys set archived_at = now()");
  await expect(send("depois", 1)).rejects.toThrow(/chave inválida/);
});

it("avisos com o app fechado: só com o segredo, sem repetir e sem misturar pessoas", async () => {
  await db.exec("reset role; insert into push_config values (true, encode(sha256('segredo-certo'), 'hex'), 'publica', 'privada')");
  await as(A);
  expect((await db.query("select push_key() k")).rows).toEqual([{ k: "publica" }]);
  await expect(db.exec("select * from push_config")).rejects.toThrow(/permission denied/);
  await expect(db.exec("select push_load('segredo-certo', '2033-03-03')")).rejects.toThrow(/permission denied/);
  const [p, a] = ["p".repeat(30), "a".repeat(20)];
  await db.exec(`insert into push_subscriptions (endpoint, p256dh, auth) values ('https://web.push.apple.com/a', '${p}', '${a}');
    insert into reminders (title, time, frequency, start_date) values ('Aviso A', '08:00', 'diaria', '2033-03-01');
    insert into tasks (title, due_date, due_time) values ('Tarefa A', '2033-03-03', '09:00'), ('Sem hora', '2033-03-03', null);
    insert into alarms (title, kind, time, weekdays, once_on, active) values ('Quinta', 'acordar', '06:00', '{4}', null, true), ('Sexta', 'acordar', '06:00', '{5}', null, true),
      ('Uma vez', 'geral', '07:00', '{}', '2033-03-03', true), ('Desligado', 'geral', '07:00', '{4}', null, false)`);
  await as(B);
  await db.exec("insert into reminders (title, time, frequency, start_date) values ('Aviso B', '08:00', 'diaria', '2033-03-01')");
  expect((await db.query("select * from push_subscriptions")).rows).toHaveLength(0);

  await db.exec("reset role; select set_config('test.uid', '', false); set role anon;");
  await expect(db.exec("select push_load('errado', '2033-03-03')")).rejects.toThrow(/Chave inválida/);
  await expect(db.exec("select push_check('segredo-certo')")).rejects.toThrow(/permission denied/);
  const load = async () => (await db.query<{ d: { people: { user_id: string; devices: object[]; reminders: { title: string; done: boolean }[]; tasks: { title: string }[]; alarms: { title: string }[] }[] } }>("select push_load('segredo-certo', '2033-03-03') d")).rows[0].d.people;
  const [person, ...others] = await load();
  expect(others).toHaveLength(0);
  expect(person).toMatchObject({ user_id: A, tasks: [{ title: "Tarefa A" }], devices: [{ endpoint: "https://web.push.apple.com/a" }] });
  expect(person.alarms.map((r) => r.title).sort()).toEqual(["Quinta", "Uma vez"]);
  expect(person.reminders.map((r) => r.title)).toContain("Aviso A");
  expect(person.reminders.map((r) => r.title)).not.toContain("Aviso B");
  const claim = async (keys: string) => (await db.query<{ push_claim: string }>(`select push_claim('segredo-certo', '${A}', array[${keys}])`)).rows.map((r) => r.push_claim);
  expect(await claim("'k1','k2'")).toEqual(["k1", "k2"]);
  expect(await claim("'k2','k3'")).toEqual(["k3"]);
  await db.exec("select push_gone('segredo-certo', 'https://web.push.apple.com/a')");
  expect(await load()).toHaveLength(0);
});

it("resposta \"esqueci\" para de cobrar, e o calendário só abre com a chave", async () => {
  await as(A);
  await db.exec(`update push_subscriptions set archived_at = null;
    insert into calendar_keys (key_hash) values (encode(sha256('chave-certa'), 'hex'));
    insert into events (title, event_date, start_time) values ('Dentista', '2033-03-05', '14:00');
    insert into reminder_completions (reminder_id, occurrence_on, answer) select id, '2033-03-03', 'esqueci' from reminders where title = 'Aviso A'`);
  await expect(db.exec("update reminder_completions set answer = 'talvez'")).rejects.toThrow(/check/);
  await expect(db.exec("select calendar_feed('chave-certa', '2033-03-03')")).rejects.toThrow(/permission denied/);
  await db.exec("reset role; select set_config('test.uid', '', false); set role anon;");
  type Row = { title: string; done?: boolean };
  const push = (await db.query<{ d: { people: { reminders: Row[] }[] } }>("select push_load('segredo-certo', '2033-03-03') d")).rows[0].d;
  expect(push.people[0].reminders.find((r) => r.title === "Aviso A")?.done).toBe(true);
  await expect(db.exec("select calendar_feed('errada', '2033-03-03')")).rejects.toThrow(/chave inválida/);
  const feed = (await db.query<{ d: Record<"reminders" | "tasks" | "events" | "alarms", Row[]> }>("select calendar_feed('chave-certa', '2033-03-03') d")).rows[0].d;
  expect(feed.reminders.find((r) => r.title === "Aviso A")?.done).toBe(true);
  expect(feed.reminders.map((r) => r.title)).not.toContain("Aviso B");
  expect(feed.tasks.map((t) => t.title)).toEqual(["Tarefa A"]);
  expect(feed.events.map((t) => t.title)).toContain("Dentista");
  expect(feed.alarms.map((t) => t.title)).not.toContain("Desligado");
  await as(A);
  await db.exec("update calendar_keys set archived_at = now()");
  await db.exec("reset role; set role anon;");
  await expect(db.exec("select calendar_feed('chave-certa', '2033-03-03')")).rejects.toThrow(/chave inválida/);
});

it("computador: dá sinal, leva só pedidos novos e de uma lista fechada", async () => {
  await as(A);
  const ping = async (event: string | null) => (await db.query<{ command: string }>("select command from device_ping('PC de teste', $1)", [event])).rows;
  expect(await ping("iniciou")).toHaveLength(0);
  expect(await ping("iniciou")).toHaveLength(0); // reabrir o programa não é ligar de novo
  expect((await db.query<{ kind: string }>("select kind from device_events")).rows.map((r) => r.kind)).toEqual(["ligou"]);
  await db.exec("insert into device_commands (device_id, command) select id, 'bloquear' from devices");
  await db.exec("insert into device_commands (device_id, command, created_at) select id, 'desligar', now() - interval '5 minutes' from devices");
  await expect(db.exec("insert into device_commands (device_id, command) select id, 'formatar' from devices")).rejects.toThrow(/check/);
  expect((await ping(null)).map((r) => r.command)).toEqual(["bloquear"]);
  expect(await ping(null)).toHaveLength(0);
  const id = (await db.query<{ id: string }>("select id from devices")).rows[0].id;
  await as(B);
  expect((await db.query("select * from devices")).rows).toHaveLength(0);
  await expect(db.exec(`insert into device_commands (device_id, command) values ('${id}', 'desligar')`)).rejects.toThrow(/foreign key|row-level/);
  await db.exec("reset role; set role anon;");
  await expect(db.exec("select device_ping('x')")).rejects.toThrow(/permission denied/);
});

it("recusa uma segunda conta depois de publicado", async () => {
  await db.exec("reset role;");
  await expect(db.exec("insert into auth.users values ('00000000-0000-0000-0000-00000000000c')")).rejects.toThrow(/uma conta só/);
});
