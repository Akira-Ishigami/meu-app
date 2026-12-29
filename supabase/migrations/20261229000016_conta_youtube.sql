-- Conta do YouTube conectada pelo login do Google, só para leitura.
-- Os códigos de acesso são gravados cifrados pelo servidor do app (ver src/lib/secret-box.ts).
create table public.youtube_accounts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  client_id text not null check (client_id ~ '^[0-9]+-[0-9a-z]+\.apps\.googleusercontent\.com$'),
  client_secret text not null,
  refresh_token text,
  access_token text,
  expires_at timestamptz,
  connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.youtube_accounts enable row level security;
revoke all on public.youtube_accounts from anon, authenticated;
grant select, insert, update on public.youtube_accounts to authenticated;
create policy dono_le on public.youtube_accounts for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.youtube_accounts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.youtube_accounts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger youtube_accounts_updated_at before update on public.youtube_accounts for each row execute function public.set_updated_at();
