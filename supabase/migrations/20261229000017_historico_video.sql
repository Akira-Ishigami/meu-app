-- Vídeos do YouTube tocados pelo app e onde cada um parou, para continuar em outro aparelho.
create table public.video_history (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (char_length(title) between 1 and 300),
  note text not null default '' check (char_length(note) <= 300),
  cover text check (char_length(cover) <= 500),
  time_label text check (char_length(time_label) <= 12),
  -- Em segundos.
  position int not null default 0 check (position >= 0),
  length int not null default 0 check (length >= 0),
  -- O que toca depois deste.
  queue jsonb not null default '[]' check (jsonb_typeof(queue) = 'array' and pg_column_size(queue) < 100000),
  seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index video_history_recent on public.video_history (user_id, seen_at desc);
alter table public.video_history enable row level security;
revoke all on public.video_history from anon, authenticated;
grant select, insert, update on public.video_history to authenticated;
create policy dono_le on public.video_history for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.video_history for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.video_history for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger video_history_updated_at before update on public.video_history for each row execute function public.set_updated_at();
