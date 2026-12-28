-- Gastos automáticos: o iPhone manda o texto do aviso do banco e o app lança o gasto.
alter table public.expenses drop constraint expenses_origin_check;
alter table public.expenses add constraint expenses_origin_check check (origin in ('app', 'claude', 'aviso'));
alter table public.incomes drop constraint incomes_origin_check;
alter table public.incomes add constraint incomes_origin_check check (origin in ('app', 'claude', 'aviso'));
alter table public.incomes add constraint incomes_id_user_key unique (id, user_id);

-- Só o código derivado (SHA-256) da chave fica no banco. A chave só serve para mandar avisos, não lê nada.
create table public.capture_keys (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  last_used_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  app text not null default '' check (char_length(app) <= 100),
  raw text not null default '' check (char_length(raw) <= 2000),
  status text not null check (status in ('lancado', 'conferir', 'ignorado')),
  reason text not null default '',
  kind text not null default 'gasto' check (kind in ('gasto', 'ganho')),
  description text not null default '' check (char_length(description) <= 200),
  amount_cents int check (amount_cents > 0),
  category text not null default 'outros' check (category in
    ('mercado','alimentacao','transporte','moradia','contas','saude','lazer','compras','educacao','outros')),
  method text not null default 'pix' check (method in ('pix','debito','credito','dinheiro')),
  happened_on date not null,
  expense_id uuid,
  income_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'conferir' or (amount_cents is not null and char_length(btrim(description)) > 0)),
  foreign key (expense_id, user_id) references public.expenses (id, user_id),
  foreign key (income_id, user_id) references public.incomes (id, user_id)
);
create index notices_user on public.notices (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['capture_keys','notices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy dono_le on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_cria on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_edita on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- Única porta aberta sem login. Quem chama precisa da chave de 256 bits; ela só cria, nunca devolve dados guardados.
create function public.capture_notice(p_key text, p_app text, p_raw text, p_status text, p_reason text, p_kind text,
  p_description text, p_amount int, p_category text, p_method text, p_on date)
returns table (status text, reason text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  u uuid;
  st text := p_status;
  why text := p_reason;
  cat text := p_category;
  same text;
  exp uuid;
  inc uuid;
begin
  -- A trava na linha faz dois avisos ao mesmo tempo entrarem um de cada vez.
  select k.user_id into u from public.capture_keys k
    where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex') and k.archived_at is null for update;
  if u is null then raise exception 'chave inválida' using errcode = '28000'; end if;
  update public.capture_keys k set last_used_at = now() where k.user_id = u;

  -- O iPhone pode disparar duas vezes o mesmo aviso.
  if p_raw <> '' and exists (select 1 from public.notices n where n.user_id = u and n.raw = p_raw and n.app = p_app
      and n.created_at > now() - interval '2 minutes') then
    return query select 'repetido'::text, 'Este aviso já tinha chegado.'::text;
    return;
  end if;

  if st = 'lancado' then
    if p_kind = 'gasto' then
      select 'Já existe um gasto igual neste dia: ' || e.description into same from public.expenses e
        where e.user_id = u and e.archived_at is null and e.amount_cents = p_amount and e.spent_on = p_on limit 1;
      if same is null then
        select 'Pode ser a conta ' || b.name || '. Se for, marque como paga e ignore este aviso.' into same from public.bills b
          where b.user_id = u and b.archived_at is null and b.amount_cents = p_amount and not exists (
            select 1 from public.bill_payments p where p.bill_id = b.id and p.month = date_trunc('month', p_on)::date and p.paid_at is not null) limit 1;
      end if;
    else
      select 'Já existe um ganho igual neste dia: ' || i.description into same from public.incomes i
        where i.user_id = u and i.archived_at is null and i.amount_cents = p_amount and i.received_on = p_on limit 1;
    end if;
    if same is not null then st := 'conferir'; why := same; end if;
  end if;

  -- Loja já conhecida: repete a categoria que a pessoa usou da última vez.
  if p_kind = 'gasto' then
    select coalesce((select e.category from public.expenses e where e.user_id = u and e.archived_at is null
      and lower(e.description) = lower(p_description) order by e.updated_at desc limit 1), p_category) into cat;
  end if;

  if st = 'lancado' and p_kind = 'gasto' then
    insert into public.expenses (user_id, description, amount_cents, category, method, spent_on, origin)
      values (u, p_description, p_amount, cat, p_method, p_on, 'aviso') returning id into exp;
  elsif st = 'lancado' then
    insert into public.incomes (user_id, description, amount_cents, received_on, origin)
      values (u, p_description, p_amount, p_on, 'aviso') returning id into inc;
  end if;
  insert into public.notices (user_id, app, raw, status, reason, kind, description, amount_cents, category, method, happened_on, expense_id, income_id)
    values (u, p_app, p_raw, st, why, p_kind, p_description, p_amount, cat, p_method, p_on, exp, inc);
  return query select st, why;
end $$;

-- Resolve um aviso em dúvida: lança como gasto ou ganho, ou deixa de lado. Uma vez só.
create function public.resolve_notice(p_id uuid, p_as text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  n public.notices;
  exp uuid;
  inc uuid;
begin
  if p_as not in ('gasto', 'ganho', 'ignorar') then raise exception 'escolha inválida'; end if;
  select * into n from public.notices where id = p_id for update;
  if not found then raise exception 'aviso não encontrado'; end if;
  if n.status <> 'conferir' then return; end if;
  if p_as = 'gasto' then
    insert into public.expenses (description, amount_cents, category, method, spent_on, origin)
      values (n.description, n.amount_cents, n.category, n.method, n.happened_on, 'aviso') returning id into exp;
  elsif p_as = 'ganho' then
    insert into public.incomes (description, amount_cents, received_on, origin)
      values (n.description, n.amount_cents, n.happened_on, 'aviso') returning id into inc;
  end if;
  update public.notices set status = case when p_as = 'ignorar' then 'ignorado' else 'lancado' end,
    kind = case when p_as = 'ignorar' then kind else p_as end,
    reason = case when p_as = 'ignorar' then 'Você deixou de lado.' else '' end,
    expense_id = exp, income_id = inc where id = n.id;
end $$;

revoke execute on function public.capture_notice(text, text, text, text, text, text, text, int, text, text, date),
  public.resolve_notice(uuid, text) from public, anon, authenticated;
grant execute on function public.capture_notice(text, text, text, text, text, text, text, int, text, text, date) to anon;
grant execute on function public.resolve_notice(uuid, text) to authenticated;
