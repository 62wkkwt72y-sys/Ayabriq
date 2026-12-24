-- ayabriq_magasinier_historique
-- le magasinier voit l'historique des machines (lecture seule) et le nom des équipes
alter policy prod_arrets_lire on public.prod_arrets using (priv.a_role('admin','bureau','patron','chef_production','chef_equipe','magasinier'));
alter policy equipes_lire on public.equipes using (priv.a_role('admin','bureau','patron','chef_production','chef_equipe','magasinier'));
