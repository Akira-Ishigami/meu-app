-- Bíblia: o texto fica no app; o banco guarda onde a pessoa parou e o que marcou.
create table public.bible_places (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  book smallint not null check (book between 1 and 66),
  chapter smallint not null check (chapter between 1 and 150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bible_marks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book smallint not null check (book between 1 and 66),
  chapter smallint not null check (chapter between 1 and 150),
  verse smallint not null check (verse between 1 and 176),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, book, chapter, verse)
);

-- Desejos de compra. Ao comprar, vira um gasto.
create table public.wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  price_cents int check (price_cents > 0),
  category text not null default 'compras' check (category in
    ('mercado','alimentacao','transporte','moradia','contas','saude','lazer','compras','educacao','outros')),
  priority text not null default 'media' check (priority in ('baixa', 'media', 'alta')),
  link text not null default '' check (link = '' or link ~ '^https?://'),
  photo_id uuid,
  bought_at timestamptz,
  expense_id uuid,
  origin text not null default 'app' check (origin in ('app', 'claude')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (photo_id, user_id) references public.photos (id, user_id),
  foreign key (expense_id, user_id) references public.expenses (id, user_id)
);
create index wishes_user on public.wishes (user_id) where archived_at is null;

do $$
declare t text;
begin
  foreach t in array array['bible_places','bible_marks','wishes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy dono_le on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_cria on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_edita on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- Comprar lança o gasto uma vez só; desfazer arquiva esse gasto. Tudo ou nada.
create function public.buy_wish(p_wish uuid, p_amount int, p_method text, p_on date) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  w public.wishes;
  exp uuid;
begin
  select * into w from public.wishes where id = p_wish and archived_at is null for update;
  if not found then raise exception 'desejo não encontrado'; end if;
  if w.bought_at is not null then return; end if;
  insert into public.expenses (description, amount_cents, category, method, spent_on)
    values (w.name, p_amount, w.category, p_method, p_on) returning id into exp;
  update public.wishes set bought_at = now(), expense_id = exp where id = w.id;
end $$;

create function public.undo_buy_wish(p_wish uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare w public.wishes;
begin
  select * into w from public.wishes where id = p_wish for update;
  if not found then raise exception 'desejo não encontrado'; end if;
  if w.bought_at is null then return; end if;
  update public.expenses set archived_at = now() where id = w.expense_id and archived_at is null;
  update public.wishes set bought_at = null, expense_id = null where id = w.id;
end $$;
revoke execute on function public.buy_wish(uuid, int, text, date), public.undo_buy_wish(uuid) from public, anon;
grant execute on function public.buy_wish(uuid, int, text, date), public.undo_buy_wish(uuid) to authenticated;
