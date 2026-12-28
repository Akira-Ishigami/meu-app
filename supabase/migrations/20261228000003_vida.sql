-- Fotos, gastos, agenda, listas, "onde guardei" e conversa com o assistente.

-- Fotos em base64, já reduzidas no aparelho antes do envio.
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data text not null check (char_length(data) between 1 and 4000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

alter table public.notes add column photo_id uuid;
alter table public.notes add foreign key (photo_id, user_id) references public.photos (id, user_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  amount_cents int not null check (amount_cents > 0),
  category text not null default 'outros' check (category in
    ('mercado','alimentacao','transporte','moradia','contas','saude','lazer','compras','educacao','outros')),
  method text not null default 'pix' check (method in ('pix','debito','credito','dinheiro')),
  spent_on date not null,
  photo_id uuid,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (photo_id, user_id) references public.photos (id, user_id)
);
create index expenses_user_date on public.expenses (user_id, spent_on) where archived_at is null;

create table public.category_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (category in
    ('mercado','alimentacao','transporte','moradia','contas','saude','lazer','compras','educacao','outros')),
  limit_cents int check (limit_cents > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category)
);

create table public.finance_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  monthly_income_cents int check (monthly_income_cents > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  amount_cents int not null check (amount_cents > 0),
  due_day smallint not null check (due_day between 1 and 31),
  category text not null default 'contas' check (category in
    ('mercado','alimentacao','transporte','moradia','contas','saude','lazer','compras','educacao','outros')),
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_id uuid not null,
  month date not null check (extract(day from month) = 1),
  paid_at timestamptz,
  expense_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bill_id, month),
  foreign key (bill_id, user_id) references public.bills (id, user_id) on delete cascade,
  foreign key (expense_id, user_id) references public.expenses (id, user_id)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  details text not null default '',
  location text not null default '',
  event_date date not null,
  start_time time,
  end_time time,
  repeat text not null default 'nenhuma' check (repeat in ('nenhuma', 'semanal', 'anual')),
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time is null or (start_time is not null and end_time > start_time))
);
create index events_user on public.events (user_id, event_date) where archived_at is null;

-- "Onde guardei": item e lugar.
create table public.places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item text not null check (char_length(btrim(item)) between 1 and 200),
  location text not null check (char_length(btrim(location)) between 1 and 500),
  photo_id uuid,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (photo_id, user_id) references public.photos (id, user_id)
);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  list_id uuid not null,
  text text not null check (char_length(btrim(text)) between 1 and 200),
  done_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (list_id, user_id) references public.lists (id, user_id) on delete cascade
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  photo_id uuid,
  actions text[] not null default '{}',
  archived_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  foreign key (photo_id, user_id) references public.photos (id, user_id)
);
create index chat_user on public.chat_messages (user_id, created_at desc) where archived_at is null;

do $$
declare t text;
begin
  foreach t in array array['photos','expenses','category_limits','finance_settings','bills','bill_payments',
                           'events','places','lists','list_items','chat_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy dono_le on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_cria on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_edita on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- Pagar uma conta lança o gasto do mês; desfazer arquiva esse gasto. Tudo ou nada.
create function public.set_bill_paid(p_bill uuid, p_month date, p_paid boolean, p_on date) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  b public.bills;
  pay public.bill_payments;
  exp uuid;
begin
  select * into b from public.bills where id = p_bill;
  if not found then raise exception 'conta não encontrada'; end if;
  insert into public.bill_payments (bill_id, month) values (p_bill, p_month)
    on conflict (bill_id, month) do nothing;
  select * into pay from public.bill_payments where bill_id = p_bill and month = p_month for update;
  if p_paid and pay.paid_at is null then
    insert into public.expenses (description, amount_cents, category, spent_on)
      values (b.name, b.amount_cents, b.category, p_on) returning id into exp;
    update public.bill_payments set paid_at = now(), expense_id = exp where id = pay.id;
  elsif not p_paid and pay.paid_at is not null then
    update public.expenses set archived_at = now() where id = pay.expense_id;
    update public.bill_payments set paid_at = null, expense_id = null where id = pay.id;
  end if;
end $$;
revoke execute on function public.set_bill_paid(uuid, date, boolean, date) from public, anon;
grant execute on function public.set_bill_paid(uuid, date, boolean, date) to authenticated;
