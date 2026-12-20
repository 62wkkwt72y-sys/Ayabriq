create schema if not exists priv;
revoke all on schema priv from public, anon;
grant usage on schema priv to authenticated;
alter function public.mon_role() set schema priv;
alter function public.a_role(variadic text[]) set schema priv;
alter function public.mon_equipe() set schema priv;
alter function public.journaliser() set schema priv;
alter function public.proteger_saisie() set schema priv;
create or replace function priv.a_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(priv.mon_role() = any(roles), false)
$$;
revoke all on function priv.mon_role(), priv.a_role(variadic text[]), priv.mon_equipe(), priv.journaliser(), priv.proteger_saisie() from public, anon, authenticated;
grant execute on function priv.mon_role(), priv.a_role(variadic text[]), priv.mon_equipe() to authenticated;
