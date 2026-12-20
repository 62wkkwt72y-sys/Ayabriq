-- ayabriq_magasin_demandes
-- pièces de rechange de chaque machine
create table public.machine_pieces (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references public.machines(id) on delete cascade,
  piece_id uuid not null references public.pieces(id) on delete cascade,
  quantite numeric default 1,
  remarque text,
  unique (machine_id, piece_id)
);

-- demandes de pièces (chef d'équipe -> magasinier)
create table public.demandes_pieces (
  id uuid primary key,
  date date not null,
  equipe_id uuid references public.equipes(id),
  machine_id uuid not null references public.machines(id),
  piece_id uuid references public.pieces(id),
  piece_libre text,
  quantite numeric not null check (quantite > 0),
  motif text not null check (motif in ('Panne','Usure','Entretien','Casse','Autre')),
  description text not null,
  urgence text not null default 'Normale' check (urgence in ('Normale','Urgente','Machine arrêtée')),
  statut text not null default 'en_attente' check (statut in ('en_attente','livree','refusee','annulee')),
  quantite_livree numeric,
  reponse text,
  traite_par uuid, traite_le timestamptz,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now(),
  check (piece_id is not null or coalesce(piece_libre,'') <> '')
);
alter table public.stock_mouvements add column demande_id uuid references public.demandes_pieces(id);

-- règles de modification des demandes
create or replace function priv.controle_demande() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := priv.mon_role();
begin
  if tg_op = 'INSERT' then
    new.saisi_par := auth.uid(); new.saisi_le := now();
    new.statut := 'en_attente'; new.traite_par := null; new.traite_le := null; new.quantite_livree := null; new.reponse := null;
    return new;
  end if;
  -- les champs de la demande ne changent jamais
  new.saisi_par := old.saisi_par; new.saisi_le := old.saisi_le; new.date := old.date;
  new.machine_id := old.machine_id; new.piece_id := old.piece_id; new.piece_libre := old.piece_libre;
  new.quantite := old.quantite; new.motif := old.motif; new.description := old.description;
  new.equipe_id := old.equipe_id; new.urgence := old.urgence;
  if old.statut <> 'en_attente' and r <> 'admin' then
    raise exception 'Cette demande est déjà traitée';
  end if;
  if new.statut is distinct from old.statut then
    if r in ('magasinier','admin') and new.statut in ('livree','refusee') then
      new.traite_par := auth.uid(); new.traite_le := now();
      if new.statut = 'livree' then
        new.quantite_livree := coalesce(new.quantite_livree, old.quantite);
        if old.piece_id is not null then
          insert into public.stock_mouvements(id, date, piece_id, type, quantite, machine_id, demande_id, motif)
          values (gen_random_uuid(), current_date, old.piece_id, 'sortie', new.quantite_livree, old.machine_id, old.id,
                  'Demande : ' || left(old.description, 80));
        end if;
      end if;
    elsif new.statut = 'annulee' and old.saisi_par = auth.uid() then
      new.traite_par := auth.uid(); new.traite_le := now();
    else
      raise exception 'Action non autorisée sur cette demande';
    end if;
  else
    new.traite_par := old.traite_par; new.traite_le := old.traite_le; new.quantite_livree := old.quantite_livree;
  end if;
  new.supprime := old.supprime;
  return new;
end $$;
revoke all on function priv.controle_demande() from public, anon, authenticated;
create trigger demandes_controle before insert or update on public.demandes_pieces for each row execute function priv.controle_demande();
create trigger demandes_journal after insert or update or delete on public.demandes_pieces for each row execute function priv.journaliser();
create trigger machine_pieces_journal after insert or update or delete on public.machine_pieces for each row execute function priv.journaliser();

alter table public.machine_pieces enable row level security;
alter table public.demandes_pieces enable row level security;

create policy machine_pieces_lire on public.machine_pieces for select
  using (priv.a_role('admin','bureau','patron','magasinier','chef_production','chef_equipe'));
create policy machine_pieces_ecrire on public.machine_pieces for all
  using (priv.a_role('admin','magasinier','chef_production')) with check (priv.a_role('admin','magasinier','chef_production'));

create policy demandes_lire on public.demandes_pieces for select using (
  priv.a_role('admin','bureau','patron','magasinier','chef_production')
  or (priv.a_role('chef_equipe') and (saisi_par = auth.uid() or equipe_id = priv.mon_equipe())));
create policy demandes_ajout on public.demandes_pieces for insert with check (
  priv.a_role('admin','chef_production')
  or (priv.a_role('chef_equipe') and equipe_id = priv.mon_equipe()));
create policy demandes_modif on public.demandes_pieces for update using (
  priv.a_role('admin','magasinier') or saisi_par = auth.uid());
create policy demandes_effacer on public.demandes_pieces for delete using (priv.a_role('admin'));

-- le catalogue des pièces est visible par la production (pour demander)
drop policy pieces_lire on public.pieces;
create policy pieces_lire on public.pieces for select
  using (priv.a_role('admin','bureau','patron','magasinier','chef_production','chef_equipe'));
-- les sorties créées par une demande passent par le trigger (security definer)

grant select, insert, update, delete on public.machine_pieces, public.demandes_pieces to authenticated;
grant all on public.machine_pieces, public.demandes_pieces to service_role;;
