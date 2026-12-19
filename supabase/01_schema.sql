-- =====================================================================
--  AYABRIQ — gestion usine : flotte + production
--  Base Supabase (PostgreSQL) — à coller dans SQL Editor puis "Run"
--  Sécurité : chaque table est protégée par RLS (Row Level Security).
--  Personne ne voit rien sans compte ; chaque rôle ne voit que son domaine.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Comptes et rôles
-- ---------------------------------------------------------------------
create table public.profils (
  id          uuid primary key references auth.users(id) on delete cascade,
  nom         text not null,
  role        text not null check (role in
                ('admin','bureau','patron','pompiste','magasinier','chef_production','chef_equipe')),
  equipe_id   uuid,
  actif       boolean not null default true,
  cree_le     timestamptz not null default now()
);

-- rôle de la personne connectée (null si compte bloqué)
create or replace function public.mon_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profils where id = auth.uid() and actif
$$;

create or replace function public.a_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mon_role() = any(roles), false)
$$;

create or replace function public.mon_equipe() returns uuid
language sql stable security definer set search_path = public as $$
  select equipe_id from public.profils where id = auth.uid() and actif
$$;

alter table public.profils enable row level security;
create policy profils_lire on public.profils for select
  using (id = auth.uid() or public.a_role('admin','bureau','patron','chef_production'));
create policy profils_admin on public.profils for all
  using (public.a_role('admin')) with check (public.a_role('admin'));

-- groupes de rôles (raccourcis)
--   tout_voir   : admin, bureau, patron
--   flotte_ecr  : admin, bureau
--   prod_ecr    : admin, chef_production (+ chef_equipe pour son équipe)

-- colonnes communes ajoutées à chaque table de saisie
--   id uuid (généré par le téléphone : permet la saisie hors ligne)
--   saisi_par uuid, saisi_le timestamptz, supprime boolean

-- ---------------------------------------------------------------------
-- 2. Réglages
-- ---------------------------------------------------------------------
create table public.reglages (
  cle    text primary key,
  valeur jsonb not null,
  maj_le timestamptz not null default now(),
  maj_par uuid default auth.uid()
);
alter table public.reglages enable row level security;
create policy reglages_lire on public.reglages for select using (public.mon_role() is not null);
create policy reglages_ecrire on public.reglages for all
  using (public.a_role('admin','bureau','chef_production'))
  with check (public.a_role('admin','bureau','chef_production'));

-- ---------------------------------------------------------------------
-- 3. FLOTTE
-- ---------------------------------------------------------------------
create table public.chauffeurs (
  id uuid primary key default gen_random_uuid(),
  nom text not null, tel text, permis text, permis_fin date, visite_fin date,
  actif boolean not null default true,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

create table public.vehicules (
  id uuid primary key default gen_random_uuid(),
  matricule text not null unique,
  type text not null check (type in ('camion','tracteur','semi','remorque','trax','poclain','clark','pickup','potchar','voiture','engin')),
  marque text, chauffeur_id uuid references public.chauffeurs(id),
  energie text not null default 'Gazoil',
  compteur_depart numeric not null default 0,
  conso_norme numeric, essieux int default 2,
  fin_assurance date, fin_visite date, fin_agrement date, fin_autorisation date,
  actif boolean not null default true,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

create table public.pleins (
  id uuid primary key,
  date date not null,
  vehicule_id uuid references public.vehicules(id),
  type_vehicule text not null,
  affectation text,
  exterieur_nom text, exterieur_matricule text,
  chauffeur_id uuid references public.chauffeurs(id),
  destination text, bl text,
  compteur numeric, litres numeric not null check (litres > 0), prix_litre numeric not null,
  source text not null default 'Cuve usine',
  photo_path text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now(),
  check (vehicule_id is not null or exterieur_nom is not null)
);
create unique index pleins_bl_unique on public.pleins (upper(bl)) where bl is not null and bl <> '' and not supprime;

create table public.cuve_mouvements (
  id uuid primary key,
  date date not null,
  type text not null check (type in ('reception','jaugeage')),
  litres numeric not null, prix_litre numeric, fournisseur text, bon text, remarque text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

create table public.pannes (
  id uuid primary key,
  date date not null,
  vehicule_id uuid not null references public.vehicules(id),
  compteur numeric, categorie text not null, operations text[] default '{}',
  description text not null, lieu text, chauffeur_id uuid references public.chauffeurs(id),
  cout_pieces numeric default 0, cout_main_oeuvre numeric default 0,
  statut text not null default 'En cours' check (statut in ('En cours','Réparé')),
  date_fin date,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

create table public.pneus (
  id uuid primary key,
  date date not null,
  vehicule_id uuid not null references public.vehicules(id),
  compteur numeric, objet text not null, position text not null, vers_position text,
  operation text not null, motif text, marque text, dimension text, serie text,
  fournisseur text, chauffeur_id uuid references public.chauffeurs(id), cout numeric default 0,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

create table public.documents (
  id uuid primary key,
  date date not null,
  vehicule_id uuid not null references public.vehicules(id),
  type text not null check (type in ('assurance','visite','agrement','autorisation')),
  fin date not null, numero text, organisme text, cout numeric default 0,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

create table public.pieces (
  id uuid primary key default gen_random_uuid(),
  reference text unique, nom text not null, categorie text, unite text default 'pièce',
  stock_min numeric, emplacement text, prix numeric, compatible text,
  actif boolean not null default true,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

create table public.stock_mouvements (
  id uuid primary key,
  date date not null,
  piece_id uuid not null references public.pieces(id),
  type text not null check (type in ('entree','sortie','retour','inventaire')),
  quantite numeric not null, prix_unitaire numeric, cout numeric,
  vehicule_id uuid references public.vehicules(id), machine_id uuid,
  panne_id uuid references public.pannes(id),
  fournisseur text, bon text, motif text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. PRODUCTION
-- ---------------------------------------------------------------------
create table public.produits (
  id uuid primary key default gen_random_uuid(),
  code text not null,                 -- ex : B7
  dimensions text not null,           -- ex : 25×20
  briques_par_palette int,
  briques_par_wagon int,
  ordre int default 0, actif boolean not null default true,
  unique (code, dimensions)
);

create table public.machines (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique, etape text, actif boolean not null default true, ordre int default 0
);

create table public.equipes (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique, debut time, fin time, actif boolean not null default true
);
alter table public.profils add constraint profils_equipe_fk foreign key (equipe_id) references public.equipes(id);

create table public.fours (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique, actif boolean not null default true
);

-- 4.1 Argile reçue de la carrière
create table public.prod_argile (
  id uuid primary key,
  date date not null, equipe_id uuid references public.equipes(id),
  carriere text, vehicule_id uuid references public.vehicules(id),
  voyages int, tonnes numeric, remarque text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

-- 4.2 Façonnage (briques vertes) et séchage
create table public.prod_faconnage (
  id uuid primary key,
  date date not null, equipe_id uuid not null references public.equipes(id),
  produit_id uuid not null references public.produits(id),
  quantite int not null check (quantite >= 0),
  casse int not null default 0 check (casse >= 0),
  remarque text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

create table public.prod_sechage (
  id uuid primary key,
  date date not null, equipe_id uuid references public.equipes(id),
  produit_id uuid not null references public.produits(id),
  mouvement text not null check (mouvement in ('entree','sortie')),
  quantite int not null check (quantite >= 0),
  casse int not null default 0 check (casse >= 0),
  remarque text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

-- 4.3 Cuisson (four)
create table public.prod_cuisson (
  id uuid primary key,
  date date not null, equipe_id uuid references public.equipes(id),
  four_id uuid references public.fours(id),
  produit_id uuid not null references public.produits(id),
  mouvement text not null check (mouvement in ('enfournement','defournement')),
  quantite int not null check (quantite >= 0),
  casse int not null default 0 check (casse >= 0),
  temperature numeric, remarque text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

-- 4.4 Énergie (coke pour le four, grignon pour la chaudière du séchoir)
create table public.prod_energie (
  id uuid primary key,
  date date not null, equipe_id uuid references public.equipes(id),
  combustible text not null check (combustible in ('coke','grignon')),
  usage text not null check (usage in ('four','sechoir')),
  mouvement text not null default 'consommation' check (mouvement in ('reception','consommation')),
  quantite_kg numeric not null check (quantite_kg >= 0),
  prix_tonne numeric, fournisseur text, bon text, remarque text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

-- 4.5 Arrêts machines
create table public.prod_arrets (
  id uuid primary key,
  date date not null, equipe_id uuid references public.equipes(id),
  machine_id uuid not null references public.machines(id),
  debut timestamptz not null, fin timestamptz,
  cause text not null, description text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now(),
  check (fin is null or fin >= debut)
);

-- 4.6 Stock produits finis : sorties (le défournement fait l'entrée)
create table public.prod_stock (
  id uuid primary key,
  date date not null,
  produit_id uuid not null references public.produits(id),
  mouvement text not null check (mouvement in ('sortie','inventaire','casse')),
  quantite int not null check (quantite >= 0),
  motif text,
  supprime boolean not null default false,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. Historique (qui a fait quoi) — rempli automatiquement par trigger
-- ---------------------------------------------------------------------
create table public.journal (
  id bigint generated always as identity primary key,
  le timestamptz not null default now(),
  par uuid default auth.uid(),
  table_nom text not null, ligne_id text, action text not null,
  avant jsonb, apres jsonb
);

create or replace function public.journaliser() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.journal(table_nom, ligne_id, action, avant, apres)
  values (tg_table_name,
          coalesce((case when tg_op='DELETE' then old.id else new.id end)::text, ''),
          tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

-- empêche de modifier qui a saisi / quand
create or replace function public.proteger_saisie() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.saisi_par := auth.uid(); new.saisi_le := now();
  else
    new.saisi_par := old.saisi_par; new.saisi_le := old.saisi_le;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 6. Droits par table (RLS)
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  -- table => [rôles qui lisent, rôles qui écrivent]
  regles jsonb := '{
    "chauffeurs":       [["admin","bureau","patron","pompiste","magasinier","chef_production"], ["admin","bureau"]],
    "vehicules":        [["admin","bureau","patron","pompiste","magasinier","chef_production"], ["admin","bureau"]],
    "pleins":           [["admin","bureau","patron","pompiste"],                     ["admin","bureau","pompiste"]],
    "cuve_mouvements":  [["admin","bureau","patron","pompiste"],                     ["admin","bureau","pompiste"]],
    "pannes":           [["admin","bureau","patron","magasinier"],                   ["admin","bureau","magasinier"]],
    "pneus":            [["admin","bureau","patron","magasinier"],                   ["admin","bureau","magasinier"]],
    "documents":        [["admin","bureau","patron"],                                ["admin","bureau"]],
    "pieces":           [["admin","bureau","patron","magasinier"],                   ["admin","bureau","magasinier"]],
    "stock_mouvements": [["admin","bureau","patron","magasinier"],                   ["admin","bureau","magasinier"]],
    "produits":         [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production"]],
    "machines":         [["admin","bureau","patron","chef_production","chef_equipe","magasinier"], ["admin","chef_production"]],
    "equipes":          [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production"]],
    "fours":            [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production"]],
    "prod_argile":      [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production","chef_equipe"]],
    "prod_faconnage":   [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production","chef_equipe"]],
    "prod_sechage":     [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production","chef_equipe"]],
    "prod_cuisson":     [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production","chef_equipe"]],
    "prod_energie":     [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production","chef_equipe"]],
    "prod_arrets":      [["admin","bureau","patron","chef_production","chef_equipe"], ["admin","chef_production","chef_equipe"]],
    "prod_stock":       [["admin","bureau","patron","chef_production"],              ["admin","chef_production"]]
  }';
  lire text[]; ecrire text[];
  saisie boolean;
begin
  for t in select jsonb_object_keys(regles) loop
    lire   := array(select jsonb_array_elements_text(regles->t->0));
    ecrire := array(select jsonb_array_elements_text(regles->t->1));
    saisie := exists (select 1 from information_schema.columns
                      where table_schema='public' and table_name=t and column_name='supprime');

    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select using (public.a_role(variadic %L::text[]))',
                   t||'_lire', t, lire);

    if saisie and t like 'prod\_%' and t <> 'prod_stock' then
      -- chef d''équipe : écrit seulement pour son équipe, et ne modifie que ses propres saisies
      execute format($p$create policy %I on public.%I for insert with check (
          public.a_role('admin','chef_production')
          or (public.a_role('chef_equipe') and equipe_id = public.mon_equipe()))$p$, t||'_ajout', t);
      execute format($p$create policy %I on public.%I for update using (
          public.a_role('admin','chef_production')
          or (public.a_role('chef_equipe') and saisi_par = auth.uid() and saisi_le > now() - interval '24 hours'))$p$,
          t||'_modif', t);
    elsif saisie then
      -- saisies : les rôles qui écrivent ajoutent ; on ne modifie que ses propres saisies
      -- (bureau et admin peuvent tout corriger)
      execute format('create policy %I on public.%I for insert with check (public.a_role(variadic %L::text[]))',
                     t||'_ajout', t, ecrire);
      execute format($p$create policy %I on public.%I for update using (
          public.a_role('admin','bureau')
          or (public.a_role(variadic %L::text[]) and saisi_par = auth.uid()))$p$, t||'_modif', t, ecrire);
    else
      execute format('create policy %I on public.%I for all using (public.a_role(variadic %L::text[])) with check (public.a_role(variadic %L::text[]))',
                     t||'_ecrire', t, ecrire, ecrire);
    end if;
    -- pas de suppression réelle : on marque "supprime" (l''historique reste). Seul l''admin efface vraiment.
    if saisie then
      execute format('create policy %I on public.%I for delete using (public.a_role(''admin''))', t||'_effacer', t);
      execute format('create trigger %I before insert or update on public.%I for each row execute function public.proteger_saisie()',
                     t||'_saisie', t);
    end if;
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.journaliser()',
                   t||'_journal', t);
  end loop;
end $$;

alter table public.journal enable row level security;
create policy journal_lire on public.journal for select using (public.a_role('admin','bureau','patron'));
-- personne n''écrit directement dans le journal (seulement les triggers)

-- ---------------------------------------------------------------------
-- 7. Données de départ (production)
-- ---------------------------------------------------------------------
insert into public.produits (code, dimensions, ordre) values
  ('B7',  '25×20', 1), ('B10', '25×20', 2), ('B15', '25×20', 3),
  ('B15', '25×50', 4), ('B20', '20×50', 5), ('B20', '20×25', 6)
on conflict do nothing;
