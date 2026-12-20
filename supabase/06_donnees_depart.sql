insert into public.machines (nom, etape, ordre) values
 ('Concasseur','Préparation',1),('Broyeur','Préparation',2),('Mélangeur','Préparation',3),('Laminoir','Préparation',4),
 ('Mouleuse','Façonnage',5),('Peladora','Façonnage',6),('Pince','Façonnage',7),
 ('Chaudière wagon','Séchage',8),('Citerne séchoir','Séchage',9),
 ('Doseur (caisson doseur)','Préparation',10),('Désagrégateur','Préparation',11),('Épierreur','Préparation',12),('Broyeur à meules','Préparation',13),('Excavateur à godets (pourrissoir)','Préparation',14),('Convoyeurs préparation','Préparation',15),
 ('Groupe à vide (pompe à vide)','Façonnage',20),('Coupeur','Façonnage',21),('Convoyeurs briques vertes','Façonnage',22),
 ('Ventilateurs séchoir','Séchage',30),('Transbordeur','Séchage',31),('Pousseur séchoir','Séchage',32),
 ('Doseur de coke','Cuisson',40),('Ventilateur de tirage four','Cuisson',41),('Wagons du four','Cuisson',42),('Pousseur four','Cuisson',43),
 ('Empileuse / encageuse','Emballage',50),('Déchargeuse','Emballage',51),('Cercleuse / banderoleuse','Emballage',52),('Filmeuse','Emballage',53),
 ('Compresseur','Utilités',60),('Groupe électrogène','Utilités',61),('Poste électrique / transformateur','Utilités',62)
on conflict (nom) do nothing;
insert into public.equipes (nom, debut, fin) values ('Équipe 1','06:00','14:00'),('Équipe 2','14:00','22:00') on conflict (nom) do nothing;
insert into public.fours (nom) values ('Four 1') on conflict (nom) do nothing;
insert into public.reglages (cle, valeur) values ('gazoil','{"prix":12}'::jsonb),('cuve','{"stock_depart":0,"date_depart":null,"seuil":2000}'::jsonb) on conflict (cle) do nothing;
