-- Fase 1: tarefas, anotações, lembretes e leitura bíblica.
-- Aplicar em um projeto Supabase exclusivo deste app.

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Texto de busca sem acentos e em minúsculas. O app normaliza o termo do mesmo jeito.
create function public.note_search_text(title text, content text, tags text[]) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(
    normalize(title || ' ' || content || ' ' || pg_catalog.array_to_string(tags, ' '), NFD),
    U&'[\0300-\036F]', '', 'g'))
$$;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '',
  priority text not null default 'media' check (priority in ('baixa', 'media', 'alta')),
  status text not null default 'pendente' check (status in ('pendente', 'em_andamento', 'concluida')),
  due_date date,
  due_time time,
  completed_at timestamptz,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_time is null or due_date is not null)
);
create index tasks_user_due on public.tasks (user_id, due_date) where archived_at is null;

create function public.set_task_completed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'concluida' then
    new.completed_at := null;
  elsif new.completed_at is null then
    new.completed_at := now();
  end if;
  return new;
end $$;
create trigger tasks_completed_at before insert or update on public.tasks
  for each row execute function public.set_task_completed_at();

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 200),
  content text not null default '',
  tags text[] not null default '{}',
  search_text text generated always as (public.note_search_text(title, content, tags)) stored,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (btrim(title) <> '' or btrim(content) <> '')
);
create index notes_user_updated on public.notes (user_id, updated_at desc) where archived_at is null;

create table public.reading_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  start_date date not null,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
-- Só um plano em uso por vez.
create unique index reading_plans_one_active on public.reading_plans (user_id) where archived_at is null;

create table public.reading_plan_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null,
  day_number int not null check (day_number > 0),
  passages text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plan_id, day_number),
  foreign key (plan_id, user_id) references public.reading_plans (id, user_id) on delete cascade
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  details text not null default '',
  kind text not null default 'geral' check (kind in ('geral', 'leitura_biblica')),
  frequency text not null default 'unica' check (frequency in ('unica', 'diaria', 'semanal', 'mensal')),
  weekdays smallint[] not null default '{}' check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  month_day smallint check (month_day between 1 and 31),
  "time" time not null,
  start_date date not null,
  end_date date,
  active boolean not null default true,
  reading_plan_id uuid,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (reading_plan_id, user_id) references public.reading_plans (id, user_id),
  check (frequency <> 'semanal' or cardinality(weekdays) > 0),
  check (frequency <> 'mensal' or month_day is not null),
  check (end_date is null or end_date >= start_date)
);
create index reminders_user on public.reminders (user_id) where archived_at is null;

-- completed_at nulo = marcação desfeita (nada é apagado).
create table public.reminder_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reminder_id uuid not null,
  occurrence_on date not null,
  completed_at timestamptz default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (reminder_id, occurrence_on),
  foreign key (reminder_id, user_id) references public.reminders (id, user_id) on delete cascade
);

-- RLS e permissões: só o dono lê e grava; ninguém do app recebe DELETE.
do $$
declare t text;
begin
  foreach t in array array['tasks','notes','reading_plans','reading_plan_days','reminders','reminder_completions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy dono_le on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_cria on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_edita on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;
