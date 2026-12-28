-- Despertadores, atividades que tocam como despertador e preferências de notificação.
create table public.alarms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  kind text not null default 'geral' check (kind in ('acordar', 'dormir', 'geral')),
  "time" time not null,
  -- Vazio: toca uma vez só, em once_on.
  weekdays smallint[] not null default '{}' check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  once_on date,
  -- Só desliga depois de acertar as contas.
  math boolean not null default false,
  level text not null default 'media' check (level in ('facil', 'media', 'dificil')),
  tone text not null default 'classico' check (tone in ('suave', 'sino', 'classico', 'forte')),
  active boolean not null default true,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(weekdays) > 0 or once_on is not null)
);
create index alarms_user on public.alarms (user_id) where archived_at is null;

alter table public.tasks add column rings boolean not null default false;
alter table public.reminders add column rings boolean not null default false;
alter table public.events add column rings boolean not null default false;

create table public.notify_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  tone text not null default 'suave' check (tone in ('suave', 'sino', 'classico', 'forte')),
  every_minutes smallint not null default 10 check (every_minutes in (5, 10, 15, 30)),
  tasks boolean not null default true,
  reminders boolean not null default true,
  reading boolean not null default true,
  -- Sem isto, a notificação do aparelho não diz do que se trata.
  show_title boolean not null default true,
  quiet_from time,
  quiet_to time,
  -- Uma frase por linha.
  phrases text not null default '' check (char_length(phrases) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((quiet_from is null) = (quiet_to is null))
);

do $$
declare t text;
begin
  foreach t in array array['alarms','notify_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy dono_le on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_cria on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_edita on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;
