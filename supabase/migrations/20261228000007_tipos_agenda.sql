-- Tipo do que está na agenda. O que já existia continua como compromisso.
alter table public.events add column category text not null default 'compromisso'
  check (category in ('compromisso', 'evento', 'aniversario'));
