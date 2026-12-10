# Nettoyage et état technique — Mafia Experience

## Architecture conservée

- React + Vite pour l'interface.
- Supabase Auth pour les comptes.
- Supabase PostgreSQL, RLS et fonctions RPC pour les données et règles serveur.
- Supabase Edge Functions pour les parcours QR partagés et historiques.
- Vercel pour le frontend.

Aucune conversion PHP/MySQL n'a été effectuée. Aucun fichier de connexion Supabase n'a été supprimé.

## Changements préparés dans le projet

- Le QR partagé et les inscriptions sont limités à 20 participants dans l'interface et les Edge Functions.
- L'Admin Dashboard n'offre plus la création de rôles libres : les quatre rôles officiels sont Mafia, Citoyen, Docteur et Enquêteur.
- Le panneau Group Management affiche les groupes, joueurs, codes et rôles lorsque la migration est présente.
- Les codes Group ID sont `GRP-001` à `GRP-005`.
- Les codes Player ID sont `PLY-001` à `PLY-020`.
- Les codes Role ID sont `ROLE-MAFIA`, `ROLE-CITIZEN`, `ROLE-DOCTOR` et `ROLE-INVESTIGATOR`.
- Les rôles provisoires sont masqués jusqu'à la génération des cinq groupes ; les inscriptions sont ensuite verrouillées pour préserver la répartition 5 × 4.
- Chaque affectation reçoit un UUID technique.
- Le rôle provisoire n'est pas affiché au participant avant la génération des cinq groupes.
- Le vote RPC est limité aux membres du même groupe.
- Les anciennes lignes de rôles sont conservées ; les notes historiques ont été déplacées dans `docs/archive/`.

## Nouvelle migration

`supabase/migrations/202612100003_official_groups_and_capacity_20.sql`

Cette migration est additive et doit être examinée avant application en production. Elle crée `game_groups`, ajoute les colonnes de groupe et les codes, met à jour la capacité à 20, prépare les quatre rôles officiels, génère cinq groupes de quatre, archive les affectations antérieures et isole les fonctions de vote par groupe.

**Ne pas lancer `supabase db push` sans avoir d'abord vérifié la sauvegarde, le schéma distant et l'historique des migrations.** Le ZIP ne modifie pas le projet Supabase distant.

## Fonctions non encore implémentées dans cette version

Les quatre rôles et leur attribution par groupe sont préparés. Les actions nocturnes complètes (choix de victime par la Mafia, protection du Docteur, vérification secrète par l'Enquêteur), leur résolution et l'élimination de joueurs nécessitent encore une migration/RPC et une interface dédiées. Ne pas considérer ces mécaniques comme opérationnelles à ce stade.

## Contrôles effectués sur l'archive

- Les sources JavaScript, JSX et TypeScript ont été analysées syntaxiquement après nettoyage : 25 fichiers, aucune erreur de parsing détectée.
- Le build Vite complet n'a pas pu être exécuté dans cet environnement, car les paquets npm n'ont pas pu être téléchargés depuis le registre (échec DNS `EAI_AGAIN`).
- Aucun `.env.local`, dossier `node_modules`, build `dist` ou clé secrète réelle n'est inclus dans le ZIP.
- Aucune migration n'a été appliquée et aucune Edge Function n'a été déployée sur le projet distant.
