-- Avisos que chegam com o app fechado (Web Push).
-- Cada aparelho que liberou as notificações.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://' and char_length(endpoint) <= 2000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  -- Pedido de aviso de teste.
  test_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update on public.push_subscriptions to authenticated;
create policy dono_le on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.push_subscriptions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.push_subscriptions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger push_subscriptions_updated_at before update on public.push_subscriptions for each row execute function public.set_updated_at();

-- O que já foi enviado, para o mesmo aviso nunca sair duas vezes. Só as funções abaixo alcançam.
create table public.push_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (char_length(key) <= 200),
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;

-- Chaves do envio. Uma linha só, gravada por scripts/avisos.mjs.
create table public.push_config (
  id boolean primary key default true check (id),
  secret_hash text not null,
  public_key text not null,
  private_key text not null
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;

-- A chave pública vai para o aparelho, que cria a inscrição com ela.
create function public.push_key() returns text
language sql stable security definer set search_path = '' as $$ select public_key from public.push_config $$;
revoke execute on function public.push_key() from public, anon;
grant execute on function public.push_key() to authenticated;

-- Quem chama o envio é o agendador do banco, que não tem login: prova quem é pelo segredo.
create function public.push_check(p_secret text) returns public.push_config
language plpgsql stable security definer set search_path = '' as $$
declare c public.push_config;
begin
  select * into c from public.push_config where secret_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  if not found then raise exception 'Chave inválida.' using errcode = '28000'; end if;
  return c;
end $$;
revoke execute on function public.push_check(text) from public, anon, authenticated;

create function public.push_load(p_secret text, p_on date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.push_config := public.push_check(p_secret);
begin
  return jsonb_build_object('public_key', c.public_key, 'private_key', c.private_key, 'people', coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', u.user_id,
      'name', coalesce((select p.full_name from public.profiles p where p.user_id = u.user_id), ''),
      'settings', (select to_jsonb(s) from public.notify_settings s where s.user_id = u.user_id),
      'test', (select max(d.test_at) from public.push_subscriptions d where d.user_id = u.user_id and d.archived_at is null and d.test_at > now() - interval '5 minutes'),
      'devices', (select jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth))
        from public.push_subscriptions d where d.user_id = u.user_id and d.archived_at is null),
      'reminders', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'kind', r.kind, 'frequency', r.frequency,
          'weekdays', r.weekdays, 'month_day', r.month_day, 'time', r.time, 'start_date', r.start_date, 'end_date', r.end_date,
          'done', exists (select 1 from public.reminder_completions x where x.reminder_id = r.id and x.occurrence_on = p_on and x.completed_at is not null)))
        from public.reminders r where r.user_id = u.user_id and r.active and r.archived_at is null), '[]'),
      'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'time', t.due_time))
        from public.tasks t where t.user_id = u.user_id and t.archived_at is null and t.status <> 'concluida' and t.due_date = p_on and t.due_time is not null), '[]'),
      'alarms', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'kind', a.kind, 'time', a.time))
        from public.alarms a where a.user_id = u.user_id and a.active and a.archived_at is null
          and (a.once_on = p_on or extract(dow from p_on)::smallint = any (a.weekdays))), '[]')))
    from (select distinct user_id from public.push_subscriptions where archived_at is null) u), '[]'));
end $$;

-- Reserva os avisos antes de enviar e devolve só os que ainda não tinham saído.
create function public.push_claim(p_secret text, p_user uuid, p_keys text[]) returns setof text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.push_check(p_secret);
  delete from public.push_sent where sent_at < now() - interval '30 days';
  return query insert into public.push_sent as s (user_id, key) select p_user, k from unnest(p_keys) k on conflict do nothing returning s.key;
end $$;

-- O aparelho tirou a permissão ou desinstalou o app.
create function public.push_gone(p_secret text, p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.push_check(p_secret);
  update public.push_subscriptions set archived_at = now() where endpoint = p_endpoint and archived_at is null;
end $$;
revoke execute on function public.push_load(text, date), public.push_claim(text, uuid, text[]), public.push_gone(text, text) from public, authenticated;
grant execute on function public.push_load(text, date), public.push_claim(text, uuid, text[]), public.push_gone(text, text) to anon;
