-- O app é de uma pessoa só: depois da primeira conta, o banco recusa qualquer outra.
create function public.only_one_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'Este app aceita uma conta só.';
  end if;
  return new;
end $$;
revoke all on function public.only_one_account() from public, anon, authenticated;
create trigger only_one_account before insert on auth.users for each row execute function public.only_one_account();
