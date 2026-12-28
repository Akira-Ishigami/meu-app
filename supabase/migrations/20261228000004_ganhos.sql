-- Ganhos e totais por mês, para cruzar com os gastos.
create table public.incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  amount_cents int not null check (amount_cents > 0),
  received_on date not null,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index incomes_user_date on public.incomes (user_id, received_on) where archived_at is null;

alter table public.incomes enable row level security;
revoke all on public.incomes from anon, authenticated;
grant select, insert, update on public.incomes to authenticated;
create policy dono_le on public.incomes for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.incomes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.incomes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger incomes_updated_at before update on public.incomes for each row execute function public.set_updated_at();

-- Um registro por mês do período, inclusive os sem movimento. Respeita o RLS de quem chama.
create function public.month_totals(p_from date, p_to date)
returns table (month date, earned bigint, spent bigint)
language sql stable security invoker set search_path = '' as $$
  select m::date,
    (select coalesce(sum(i.amount_cents), 0) from public.incomes i
      where i.archived_at is null and i.received_on >= m::date and i.received_on < (m + interval '1 month')::date),
    (select coalesce(sum(e.amount_cents), 0) from public.expenses e
      where e.archived_at is null and e.spent_on >= m::date and e.spent_on < (m + interval '1 month')::date)
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 month') m
  order by 1
$$;
revoke execute on function public.month_totals(date, date) from public, anon;
grant execute on function public.month_totals(date, date) to authenticated;
