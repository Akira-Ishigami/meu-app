-- Meus computadores: o JARVIS avisa que está ligado e recebe do celular alguns comandos.
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  seen_at timestamptz not null default now(),
  -- Onde foi visto por último, quando o Windows informa.
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  city text check (char_length(city) <= 80),
  located_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);
create table public.device_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  device_id uuid not null,
  kind text not null check (kind in ('ligou', 'desligou', 'suspendeu', 'voltou', 'desbloqueou', 'bloqueou')),
  created_at timestamptz not null default now(),
  foreign key (device_id, user_id) references public.devices (id, user_id) on delete cascade
);
create index device_events_recentes on public.device_events (device_id, created_at desc);
-- Só o que está nesta lista pode ser pedido: nada de rodar programas ou comandos livres.
create table public.device_commands (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  device_id uuid not null,
  command text not null check (command in ('bloquear', 'suspender', 'desligar', 'pausar', 'tocar', 'fechar_jogo', 'falar')),
  message text check (char_length(message) <= 200),
  taken_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (device_id, user_id) references public.devices (id, user_id) on delete cascade
);
create index device_commands_pendentes on public.device_commands (device_id, created_at) where taken_at is null;

alter table public.devices enable row level security;
alter table public.device_events enable row level security;
alter table public.device_commands enable row level security;
revoke all on public.devices, public.device_events, public.device_commands from anon, authenticated;
grant select, insert, update on public.devices to authenticated;
grant select, insert on public.device_events to authenticated;
grant select, insert, update on public.device_commands to authenticated;
create policy dono_le on public.devices for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.devices for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.devices for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy dono_le on public.device_events for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.device_events for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_le on public.device_commands for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.device_commands for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.device_commands for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger devices_updated_at before update on public.devices for each row execute function public.set_updated_at();

-- O computador chama de poucos em poucos segundos: diz que está vivo, conta o que houve e leva os pedidos novos.
-- Pedido com mais de um minuto não vale mais: um PC que volta depois não desliga sozinho.
create function public.device_ping(p_name text, p_event text default null, p_latitude double precision default null, p_longitude double precision default null, p_city text default null)
returns setof public.device_commands
language plpgsql security invoker set search_path = '' as $$
declare d public.devices; v_kind text := p_event;
begin
  select * into d from public.devices where user_id = auth.uid() and name = p_name;
  if not found then
    insert into public.devices (name) values (p_name) returning * into d;
    if p_event = 'iniciou' then v_kind := 'ligou'; end if;
  elsif p_event = 'iniciou' then
    -- Só reabrir o programa não é ligar o computador.
    v_kind := case when d.seen_at < now() - interval '3 minutes' then 'ligou' end;
  end if;
  update public.devices set seen_at = now(), archived_at = null,
    latitude = coalesce(p_latitude, latitude), longitude = coalesce(p_longitude, longitude), city = coalesce(p_city, city),
    located_at = case when p_latitude is null then located_at else now() end
  where id = d.id;
  if v_kind is not null then insert into public.device_events (device_id, kind) values (d.id, v_kind); end if;
  return query update public.device_commands c set taken_at = now()
    where c.device_id = d.id and c.taken_at is null and c.created_at > now() - interval '1 minute' returning c.*;
end $$;
revoke execute on function public.device_ping(text, text, double precision, double precision, text) from public, anon;
grant execute on function public.device_ping(text, text, double precision, double precision, text) to authenticated;

-- O aviso no celular de que um computador foi ligado, junto dos outros avisos.
create function public.push_computers(p_secret text, p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.push_check(p_secret);
  return coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', d.name, 'at', e.created_at))
    from public.device_events e join public.devices d on d.id = e.device_id
    where e.user_id = p_user and e.kind = 'ligou' and e.created_at > now() - interval '5 minutes'), '[]');
end $$;
revoke execute on function public.push_computers(text, uuid) from public, authenticated;
grant execute on function public.push_computers(text, uuid) to anon;
