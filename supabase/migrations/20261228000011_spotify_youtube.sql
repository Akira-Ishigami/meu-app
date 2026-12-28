-- Conta do Spotify conectada e links do YouTube.
-- Os códigos de acesso são gravados cifrados pelo servidor do app (ver src/lib/secret-box.ts).
create table public.spotify_accounts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  client_id text not null check (client_id ~ '^[0-9a-f]{32}$'),
  refresh_token text,
  access_token text,
  expires_at timestamptz,
  connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.spotify_accounts enable row level security;
revoke all on public.spotify_accounts from anon, authenticated;
grant select, insert, update on public.spotify_accounts to authenticated;
create policy dono_le on public.spotify_accounts for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.spotify_accounts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.spotify_accounts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger spotify_accounts_updated_at before update on public.spotify_accounts for each row execute function public.set_updated_at();

alter table public.songs rename column spotify_id to media_id;
alter table public.songs add column source text not null default 'spotify';
alter table public.songs drop constraint songs_kind_check;
alter table public.songs drop constraint songs_spotify_id_check;
alter table public.songs add constraint songs_media_check check (
  (source = 'spotify' and kind in ('track', 'album', 'playlist', 'artist', 'episode', 'show') and media_id ~ '^[0-9A-Za-z]{10,40}$')
  or (source = 'youtube' and kind in ('video', 'playlist') and media_id ~ '^[0-9A-Za-z_-]{11,64}$'));
