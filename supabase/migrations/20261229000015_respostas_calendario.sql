-- "Já fez?": além de feito, a pessoa pode dizer que esqueceu ou que não vai fazer.
alter table public.reminder_completions add column answer text check (answer in ('esqueci', 'nao'));
-- Quantas vezes a tarefa foi esquecida e passou para o outro dia.
alter table public.tasks add column forgot smallint not null default 0 check (forgot >= 0);

-- O que já tem resposta não é mais cobrado.
create or replace function public.push_load(p_secret text, p_on date) returns jsonb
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
          'done', exists (select 1 from public.reminder_completions x where x.reminder_id = r.id and x.occurrence_on = p_on and (x.completed_at is not null or x.answer is not null))))
        from public.reminders r where r.user_id = u.user_id and r.active and r.archived_at is null), '[]'),
      'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'time', t.due_time))
        from public.tasks t where t.user_id = u.user_id and t.archived_at is null and t.status <> 'concluida' and t.due_date = p_on and t.due_time is not null), '[]'),
      'alarms', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'kind', a.kind, 'time', a.time))
        from public.alarms a where a.user_id = u.user_id and a.active and a.archived_at is null
          and (a.once_on = p_on or extract(dow from p_on)::smallint = any (a.weekdays))), '[]')))
    from (select distinct user_id from public.push_subscriptions where archived_at is null) u), '[]'));
end $$;

-- Endereço de calendário que o iPhone assina: ele guarda os horários e avisa sem internet.
-- Só o código derivado (SHA-256) da chave fica no banco. A chave só lê títulos e horários.
create table public.calendar_keys (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  last_used_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.calendar_keys enable row level security;
revoke all on public.calendar_keys from anon, authenticated;
grant select, insert, update on public.calendar_keys to authenticated;
create policy dono_le on public.calendar_keys for select to authenticated using ((select auth.uid()) = user_id);
create policy dono_cria on public.calendar_keys for insert to authenticated with check ((select auth.uid()) = user_id);
create policy dono_edita on public.calendar_keys for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger calendar_keys_updated_at before update on public.calendar_keys for each row execute function public.set_updated_at();

create function public.calendar_feed(p_key text, p_on date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  update public.calendar_keys k set last_used_at = now()
    where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex') and k.archived_at is null returning k.user_id into u;
  if u is null then raise exception 'chave inválida' using errcode = '28000'; end if;
  return jsonb_build_object(
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'frequency', r.frequency, 'weekdays', r.weekdays,
        'month_day', r.month_day, 'time', r.time, 'start_date', r.start_date, 'end_date', r.end_date,
        'done', exists (select 1 from public.reminder_completions x where x.reminder_id = r.id and x.occurrence_on = p_on and (x.completed_at is not null or x.answer is not null))))
      from public.reminders r where r.user_id = u and r.active and r.archived_at is null), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'date', t.due_date, 'time', t.due_time))
      from public.tasks t where t.user_id = u and t.archived_at is null and t.status <> 'concluida' and t.due_date >= p_on and t.due_time is not null), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'date', e.event_date, 'time', e.start_time, 'repeat', e.repeat))
      from public.events e where e.user_id = u and e.archived_at is null and e.start_time is not null and (e.repeat <> 'nenhuma' or e.event_date >= p_on)), '[]'),
    'alarms', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'time', a.time, 'weekdays', a.weekdays, 'once_on', a.once_on))
      from public.alarms a where a.user_id = u and a.active and a.archived_at is null), '[]'));
end $$;
revoke execute on function public.calendar_feed(text, date) from public, authenticated;
grant execute on function public.calendar_feed(text, date) to anon;
