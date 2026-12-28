-- Totais por dia e por categoria, e busca nos lançamentos de qualquer época. Tudo respeita o RLS de quem chama.
create function public.day_totals(p_from date, p_to date)
returns table (day date, earned bigint, spent bigint)
language sql stable security invoker set search_path = '' as $$
  select d::date,
    (select coalesce(sum(i.amount_cents), 0) from public.incomes i where i.archived_at is null and i.received_on = d::date),
    (select coalesce(sum(e.amount_cents), 0) from public.expenses e where e.archived_at is null and e.spent_on = d::date)
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
  order by 1
$$;

create function public.category_totals(p_from date, p_to date)
returns table (category text, total bigint)
language sql stable security invoker set search_path = '' as $$
  select e.category, sum(e.amount_cents) from public.expenses e
  where e.archived_at is null and e.spent_on between p_from and p_to
  group by 1 order by 2 desc
$$;

-- Todas as palavras precisam aparecer, sem ligar para acentos. Sem datas, procura em todo o histórico.
-- matches, earned e spent somam tudo que foi encontrado, mesmo o que passar do limite de linhas.
create function public.search_moves(p_from date, p_to date, p_text text, p_kind text, p_category text, p_limit int)
returns table (kind text, id uuid, day date, description text, amount_cents int, category text, method text, photo_id uuid,
               matches bigint, earned bigint, spent bigint)
language sql stable security invoker set search_path = '' as $$
  with moves as (
    select 'ganho' as kind, i.id, i.received_on as day, i.description, i.amount_cents,
      null::text as category, null::text as method, null::uuid as photo_id, i.created_at
    from public.incomes i where i.archived_at is null and p_kind <> 'gastos' and p_category is null
    union all
    select 'gasto', e.id, e.spent_on, e.description, e.amount_cents, e.category, e.method, e.photo_id, e.created_at
    from public.expenses e where e.archived_at is null and p_kind <> 'ganhos' and (p_category is null or e.category = p_category)
  )
  select m.kind, m.id, m.day, m.description, m.amount_cents, m.category, m.method, m.photo_id,
    count(*) over (),
    coalesce(sum(m.amount_cents) filter (where m.kind = 'ganho') over (), 0),
    coalesce(sum(m.amount_cents) filter (where m.kind = 'gasto') over (), 0)
  from moves m
  where (p_from is null or m.day >= p_from) and (p_to is null or m.day <= p_to)
    and not exists (
      select 1 from regexp_split_to_table(public.note_search_text(coalesce(p_text, ''), '', '{}'), '\s+') word
      where position(word in public.note_search_text(m.description, '', '{}')) = 0)
  order by m.day desc, m.created_at desc
  limit least(p_limit, 500)
$$;

revoke execute on function public.day_totals(date, date), public.category_totals(date, date),
  public.search_moves(date, date, text, text, text, int) from public, anon;
grant execute on function public.day_totals(date, date), public.category_totals(date, date),
  public.search_moves(date, date, text, text, text, int) to authenticated;
