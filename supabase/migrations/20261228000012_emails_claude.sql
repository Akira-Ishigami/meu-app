-- Resumos dos e-mails importantes, escritos pelo Claude, e a ligação do app com o Claude.
-- O app não acessa a caixa de entrada: guarda só o resumo e o código da mensagem, para abrir no Gmail.
create table public.emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message_id text not null check (message_id ~ '^[0-9a-f]{10,32}$'),
  category text not null check (category in ('faculdade', 'linkedin', 'outros', 'jogos_oferta', 'jogos_compra')),
  sender text not null default '' check (char_length(sender) <= 100),
  title text not null check (char_length(title) between 1 and 200),
  summary text not null default '' check (char_length(summary) <= 1000),
  received_on date not null,
  -- Último dia para fazer algo: pagar, responder, aproveitar a oferta.
  due_date date,
  important boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- O mesmo e-mail nunca aparece duas vezes.
  unique (user_id, message_id)
);

create table public.claude_accounts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- Cifrada pelo servidor do app (ver src/lib/secret-box.ts).
  api_key text,
  key_end text check (char_length(key_end) <= 4),
  -- Último uso pelo conector.
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['emails','claude_accounts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy dono_le on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_cria on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_edita on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;
