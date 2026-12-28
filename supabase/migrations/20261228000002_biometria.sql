-- Aparelhos autorizados a desbloquear com Face ID ou digital (WebAuthn).
-- Guarda só a chave pública: rosto e digital nunca saem do aparelho.
create table public.passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_name text not null,
  last_used_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.passkeys enable row level security;
revoke all on public.passkeys from anon, authenticated;
grant select, insert, update on public.passkeys to authenticated;
create policy dono_le on public.passkeys for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.passkeys for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.passkeys for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger passkeys_updated_at before update on public.passkeys
  for each row execute function public.set_updated_at();
