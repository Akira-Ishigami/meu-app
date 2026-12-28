-- Nome usado nas saudações e atalhos de música do Spotify.
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.songs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  kind text not null check (kind in ('track', 'album', 'playlist', 'artist', 'episode', 'show')),
  spotify_id text not null check (spotify_id ~ '^[0-9A-Za-z]{10,40}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index songs_user on public.songs (user_id, created_at desc) where archived_at is null;

do $$
declare t text;
begin
  foreach t in array array['profiles','songs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy dono_le on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_cria on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy dono_edita on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;
