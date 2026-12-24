-- ayabriq_historique_machines
-- quelle panne, ce qui a été réparé, pièces changées : [{"id": uuid ou null, "nom": texte, "q": nombre}]
alter table public.prod_arrets
  add column if not exists panne text,
  add column if not exists reparation text,
  add column if not exists repare_par text,
  add column if not exists pieces jsonb not null default '[]'::jsonb;
alter table public.prod_arrets drop constraint if exists prod_arrets_pieces_liste;
alter table public.prod_arrets add constraint prod_arrets_pieces_liste check (jsonb_typeof(pieces) = 'array');
create index if not exists prod_arrets_machine on public.prod_arrets (machine_id, debut desc);

-- une panne ouverte par une équipe peut être terminée par l'équipe suivante
drop policy if exists prod_arrets_modif on public.prod_arrets;
create policy prod_arrets_modif on public.prod_arrets for update
  using (priv.a_role('admin','chef_production')
    or (priv.a_role('chef_equipe') and (fin is null or (saisi_par = auth.uid() and saisi_le > now() - interval '24 hours'))))
  with check (priv.a_role('admin','chef_production','chef_equipe'));

-- ... mais elle ne peut ni changer la machine, le début ou l'équipe, ni supprimer la panne d'un autre
create or replace function priv.controle_arret() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if priv.mon_role() = 'chef_equipe' and old.saisi_par is distinct from auth.uid() then
    new.machine_id := old.machine_id; new.date := old.date; new.debut := old.debut;
    new.equipe_id := old.equipe_id; new.supprime := old.supprime;
  end if;
  return new;
end $$;
revoke all on function priv.controle_arret() from public, anon, authenticated;
drop trigger if exists prod_arrets_controle on public.prod_arrets;
create trigger prod_arrets_controle before update on public.prod_arrets for each row execute function priv.controle_arret();
