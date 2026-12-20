-- ayabriq_demandes_noms
alter table public.demandes_pieces add column demandeur_nom text, add column traite_nom text;
create or replace function priv.nom_moi() returns text language sql stable security definer set search_path = public as $$
  select nom from public.profils where id = auth.uid() $$;
revoke all on function priv.nom_moi() from public, anon, authenticated;
create or replace function priv.noms_demande() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.demandeur_nom := priv.nom_moi(); new.traite_nom := null;
  else new.demandeur_nom := old.demandeur_nom;
       if new.traite_par is distinct from old.traite_par then new.traite_nom := priv.nom_moi(); else new.traite_nom := old.traite_nom; end if;
  end if;
  return new;
end $$;
revoke all on function priv.noms_demande() from public, anon, authenticated;
-- s'exécute après le contrôle (ordre alphabétique des triggers : demandes_controle puis demandes_noms)
create trigger demandes_noms before insert or update on public.demandes_pieces for each row execute function priv.noms_demande();;
