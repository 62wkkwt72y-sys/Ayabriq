-- ayabriq_gestion_complete (ajouts seulement : aucune donnée supprimée)
-- 1. produits, équipes, véhicules : données de calcul
alter table public.produits add column if not exists poids_kg numeric check (poids_kg > 0), add column if not exists stock_min int;
alter table public.equipes add column if not exists objectif_jour int;
alter table public.vehicules add column if not exists charge_utile_kg numeric check (charge_utile_kg > 0);

-- 2. lots, 2e choix, action corrective
alter table public.prod_faconnage add column if not exists lot text;
alter table public.prod_sechage add column if not exists lot text;
alter table public.prod_cuisson add column if not exists lot text, add column if not exists declassees int not null default 0 check (declassees >= 0);
alter table public.prod_stock add column if not exists qualite text not null default 'conforme' check (qualite in ('conforme','declasse')), add column if not exists lot text;
alter table public.prod_arrets add column if not exists prevention text;

-- 3. énergie : électricité, eau, inventaire du combustible
alter table public.prod_energie drop constraint if exists prod_energie_combustible_check, drop constraint if exists prod_energie_usage_check, drop constraint if exists prod_energie_mouvement_check;
alter table public.prod_energie add constraint prod_energie_combustible_check check (combustible in ('coke','grignon','electricite','eau'));
alter table public.prod_energie add constraint prod_energie_usage_check check (usage in ('four','sechoir','usine'));
alter table public.prod_energie add constraint prod_energie_mouvement_check check (mouvement in ('reception','consommation','inventaire'));
comment on column public.prod_energie.quantite_kg is 'kg pour coke et grignon, kWh pour electricite, m3 pour eau';

-- 4. nouvelles tables
create table if not exists public.prod_controles (
  id uuid primary key, date date not null, equipe_id uuid references public.equipes(id),
  etape text not null, produit_id uuid references public.produits(id), lot text,
  temperature numeric, humidite numeric, nb_controles int check (nb_controles >= 0), nb_defauts int check (nb_defauts >= 0),
  defaut text, conforme boolean not null default true, action text, remarque text,
  supprime boolean not null default false, saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(), nom text not null, tel text, ville text, adresse text,
  actif boolean not null default true, saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);
create table if not exists public.commandes (
  id uuid primary key, date date not null, numero text, client_id uuid not null references public.clients(id),
  date_souhaitee date, destination text, lignes jsonb not null default '[]'::jsonb check (jsonb_typeof(lignes) = 'array'),
  statut text not null default 'ouverte' check (statut in ('ouverte','terminee','annulee')), remarque text,
  supprime boolean not null default false, saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);
-- lignes : [{"produit_id","qualite","lot","q","casse","retour","manque"}]
create table if not exists public.livraisons (
  id uuid primary key, date date not null, numero text not null, commande_id uuid references public.commandes(id),
  client_id uuid references public.clients(id), destination text,
  vehicule_id uuid references public.vehicules(id), remorque_id uuid references public.vehicules(id), chauffeur_id uuid references public.chauffeurs(id),
  lignes jsonb not null default '[]'::jsonb check (jsonb_typeof(lignes) = 'array'),
  statut text not null default 'prevu' check (statut in ('prevu','charge','livre','annule')),
  km_depart numeric, km_retour numeric, charge_le timestamptz, livre_le timestamptz, remarque text,
  supprime boolean not null default false, saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now(),
  check (km_retour is null or km_depart is null or km_retour >= km_depart)
);
create unique index if not exists livraisons_numero_unique on public.livraisons (upper(numero)) where not supprime;
create table if not exists public.frais (
  id uuid primary key, date date not null, type text not null, montant numeric not null check (montant > 0),
  paye_avec text not null default 'caisse' check (paye_avec in ('caisse','avance')),
  livraison_id uuid references public.livraisons(id), vehicule_id uuid references public.vehicules(id), chauffeur_id uuid references public.chauffeurs(id),
  remarque text, supprime boolean not null default false, saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);
create table if not exists public.couts (
  id uuid primary key default gen_random_uuid(), mois text not null unique check (mois ~ '^\d{4}-\d{2}$'),
  argile_t numeric, coke_t numeric, grignon_t numeric, kwh numeric, eau_m3 numeric,
  main_oeuvre numeric, entretien numeric, autres numeric,
  saisi_par uuid default auth.uid(), saisi_le timestamptz not null default now()
);

-- 5. droits
do $$ declare t text; begin
  foreach t in array array['prod_controles','clients','commandes','livraisons','frais','couts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t||'_lire', t);
    execute format('drop policy if exists %I on public.%I', t||'_ajout', t);
    execute format('drop policy if exists %I on public.%I', t||'_modif', t);
    execute format('drop policy if exists %I on public.%I', t||'_effacer', t);
    execute format('create policy %I on public.%I for delete using (priv.a_role(''admin''))', t||'_effacer', t);
    execute format('drop trigger if exists %I on public.%I', t||'_saisie', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function priv.proteger_saisie()', t||'_saisie', t);
    execute format('drop trigger if exists %I on public.%I', t||'_journal', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function priv.journaliser()', t||'_journal', t);
  end loop;
end $$;
create policy prod_controles_lire on public.prod_controles for select using (priv.a_role('admin','bureau','patron','chef_production','chef_equipe'));
create policy prod_controles_ajout on public.prod_controles for insert with check (priv.a_role('admin','chef_production') or (priv.a_role('chef_equipe') and equipe_id = priv.mon_equipe()));
create policy prod_controles_modif on public.prod_controles for update using (priv.a_role('admin','chef_production') or (priv.a_role('chef_equipe') and saisi_par = auth.uid() and saisi_le > now() - interval '24 hours'));
create policy clients_lire on public.clients for select using (priv.a_role('admin','bureau','patron','chef_production'));
create policy clients_ajout on public.clients for insert with check (priv.a_role('admin','bureau'));
create policy clients_modif on public.clients for update using (priv.a_role('admin','bureau'));
create policy commandes_lire on public.commandes for select using (priv.a_role('admin','bureau','patron','chef_production'));
create policy commandes_ajout on public.commandes for insert with check (priv.a_role('admin','bureau'));
create policy commandes_modif on public.commandes for update using (priv.a_role('admin','bureau'));
-- le pompiste voit seulement les bons récents (pour ne pas ressaisir destination et BL)
create policy livraisons_lire on public.livraisons for select using (priv.a_role('admin','bureau','patron','chef_production') or (priv.a_role('pompiste') and date >= current_date - 7));
create policy livraisons_ajout on public.livraisons for insert with check (priv.a_role('admin','bureau','chef_production'));
create policy livraisons_modif on public.livraisons for update using (priv.a_role('admin','bureau') or (priv.a_role('chef_production') and statut in ('prevu','charge'))) with check (priv.a_role('admin','bureau','chef_production'));
create policy frais_lire on public.frais for select using (priv.a_role('admin','bureau','patron'));
create policy frais_ajout on public.frais for insert with check (priv.a_role('admin','bureau'));
create policy frais_modif on public.frais for update using (priv.a_role('admin','bureau'));
create policy couts_lire on public.couts for select using (priv.a_role('admin','bureau','patron'));
create policy couts_ajout on public.couts for insert with check (priv.a_role('admin','bureau'));
create policy couts_modif on public.couts for update using (priv.a_role('admin','bureau'));

-- 6. restauration : les triggers gardent l'auteur, la date et l'état d'origine
create or replace function priv.proteger_saisie() returns trigger language plpgsql set search_path = public as $$
begin
  if current_setting('app.restauration', true) = '1' then return new; end if;
  if tg_op = 'INSERT' then new.saisi_par := auth.uid(); new.saisi_le := now();
  else new.saisi_par := old.saisi_par; new.saisi_le := old.saisi_le; end if;
  return new;
end $$;
do $$ declare f text; d text; begin
  foreach f in array array['controle_demande','noms_demande'] loop
    d := pg_get_functiondef(('priv.'||f||'()')::regprocedure);
    if position('app.restauration' in d) = 0 then
      d := regexp_replace(d, '\mbegin\M', E'begin\n  if current_setting(''app.restauration'', true) = ''1'' then return new; end if;', 'i');
      execute d;
    end if;
  end loop;
end $$;
create or replace function public.restaurer(nom_table text, lignes jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare cols text; n int;
begin
  if not priv.a_role('admin') then raise exception 'Réservé à l''administrateur'; end if;
  if nom_table <> all (array['chauffeurs','vehicules','produits','equipes','fours','machines','pieces','machine_pieces','clients','reglages','couts','commandes','livraisons','frais','pleins','cuve_mouvements','pannes','pneus','documents','demandes_pieces','stock_mouvements','prod_argile','prod_faconnage','prod_sechage','prod_cuisson','prod_energie','prod_arrets','prod_stock','prod_controles']) then raise exception 'Table inconnue : %', nom_table; end if;
  if jsonb_typeof(lignes) <> 'array' or jsonb_array_length(lignes) = 0 then return 0; end if;
  perform set_config('app.restauration', '1', true);
  select string_agg(quote_ident(c.column_name), ',') into cols from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = nom_table and (lignes->0) ? c.column_name;
  execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', nom_table, cols, cols, nom_table) using lignes;
  get diagnostics n = row_count;
  perform set_config('app.restauration', '', true);
  return n;
end $$;
revoke all on function public.restaurer(text, jsonb) from public, anon;
grant execute on function public.restaurer(text, jsonb) to authenticated;

-- 7. synchronisation légère : seules les lignes changées sont téléchargées
create or replace function priv.marquer_maj() returns trigger language plpgsql set search_path = public as $$
begin new.maj_le := now(); return new; end $$;
revoke all on function priv.marquer_maj() from public, anon, authenticated;
do $$ declare t text; begin
  for t in select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' and table_name not in ('journal','profils') loop
    execute format('alter table public.%I add column if not exists maj_le timestamptz not null default now()', t);
    execute format('create index if not exists %I on public.%I (maj_le)', t||'_maj', t);
    execute format('drop trigger if exists zz_maj on public.%I', t);
    execute format('create trigger zz_maj before insert or update on public.%I for each row execute function priv.marquer_maj()', t);
  end loop;
end $$;
