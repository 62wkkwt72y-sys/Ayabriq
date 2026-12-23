-- ayabriq_catalogue_pieces
-- noms italien / espagnol, zone de la machine et pièce d'usure (le contenu est dans catalogue.json, chargé depuis l'écran Magasin)
alter table public.pieces add column if not exists nom_it text, add column if not exists nom_es text;
alter table public.machine_pieces add column if not exists groupe text, add column if not exists usure boolean not null default false, add column if not exists ordre integer;
