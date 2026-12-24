# AYABRIQ

Application de gestion de l'usine de briques : production, lots, qualité, stocks, sorties (N° BL, référence, quantité), dépenses, coûts, rapports, historique des machines (pannes répétées, pièces changées), demandes de pièces, magasin, gazoil, flotte (tableau, atelier, pneus, échéances), parc, comptes.
Web + téléphone (installable), fonctionne hors ligne.

## Contenu
- `index.html`, `app.js`, `flotte.js`, `machines.js`, `gestion.js` (sorties, stocks, dépenses, coûts), `rapports.js` (Excel, PDF, historique, sauvegarde), `langue.js` (arabe), `style.css`, `sw.js`, `manifest.json`, icônes : l'application (aucune installation, fichiers statiques).
- `catalogue.json` : catalogue de départ des pièces de chaque machine (français, italien, espagnol), chargé par le bouton de l'écran Magasin.
- `vendor/supabase.js` : bibliothèque Supabase (copie locale, pour le hors ligne).
- `supabase/01_schema.sql` … `10_gestion_complete.sql` : la base de données et les droits, à exécuter dans l'ordre.
- `supabase/functions/comptes/index.ts` : fonction serveur qui crée et gère les comptes (réservée à l'administrateur).

## Remettre l'application ailleurs
1. Créer un projet Supabase, exécuter les fichiers SQL 01 à 10 dans **SQL Editor**, puis déployer la fonction `comptes`.
2. Dans `app.js`, remplacer `SUPA_URL` et `SUPA_KEY` (clé « publishable ») par ceux du nouveau projet.
3. Mettre les fichiers sur n'importe quel hébergement de pages (GitHub Pages, Cloudflare Pages, Netlify, serveur web).
4. Créer le premier utilisateur dans Supabase (Authentication → Add user), puis lui donner le rôle admin :
   `insert into public.profils (id, nom, role) values ('<id de l'utilisateur>', '<nom>', 'admin');`

## Important
Ce fichier contient le **code** de l'application. Les **données** (saisies, comptes) sont dans Supabase :
pour les garder, faire des sauvegardes de la base (plan Pro : sauvegarde automatique chaque jour).
