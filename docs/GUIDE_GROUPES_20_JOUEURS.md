# Guide — Groupes officiels Mafia Experience (20 joueurs)

## Configuration

- 20 participants inscrits au maximum.
- 5 groupes par événement.
- 4 joueurs par groupe.
- Un rôle de chaque type par groupe : Mafia, Citoyen, Docteur et Enquêteur.

## Identifiants

- Groupes : `GRP-001` à `GRP-005`.
- Joueurs : `PLY-001` à `PLY-020`.
- Chaque affectation conserve également un UUID technique.

## Fonctionnement

1. Le QR partagé accepte au maximum 20 comptes inscrits.
2. Quand les 20 inscriptions sont terminées, l'administrateur ouvre le Dashboard.
3. Il clique sur **Générer les 5 groupes**.
4. PostgreSQL répartit aléatoirement les joueurs en cinq groupes de quatre.
5. Chaque groupe reçoit une Mafia, un Citoyen, un Docteur et un Enquêteur.
6. Les votes et listes de candidats sont limités au groupe du participant.
7. L'administrateur peut visualiser les cinq groupes dans le Dashboard.
8. Tant que les groupes ne sont pas générés, le participant ne voit pas son rôle provisoire ; son rôle définitif apparaît après la répartition.

## Migration Supabase

La migration `202612100003_official_groups_and_capacity_20.sql` ajoute `game_groups`, les colonnes d'identification joueur/groupe, la génération atomique des groupes et l'isolation des votes. Elle conserve les anciens rôles et archive les affectations précédentes avant de remplacer les rôles courants pendant la génération des groupes.

Avant application en production :

1. Effectuer une sauvegarde de la base.
2. Vérifier l'historique des migrations distantes.
3. Confirmer que les migrations historiques du projet sont déjà appliquées ou correctement réconciliées.
4. Tester la migration sur un projet de staging si disponible.
5. Appliquer la migration uniquement après validation.
6. Redéployer `create-event-access` et `redeem-event-access`.

Le ZIP ne déploie pas automatiquement les changements sur Supabase ou Vercel.

## Limite fonctionnelle à ce stade

Cette mise à jour prépare la répartition des groupes, les identifiants et l'isolation des votes. Les actions nocturnes complètes du Docteur (protection), de l'Enquêteur (vérification secrète), la résolution de nuit et l'élimination des joueurs restent une phase de développement séparée ; ne présente pas ces mécaniques comme déjà actives dans cette version.

## Codes stables des rôles

| Rôle affiché | Role ID |
|---|---|
| Mafia | `ROLE-MAFIA` |
| Citoyen | `ROLE-CITIZEN` |
| Docteur | `ROLE-DOCTOR` |
| Enquêteur | `ROLE-INVESTIGATOR` |

Chaque affectation possède également un `assignment_code` UUID unique. Les codes techniques ne révèlent pas le rôle à un autre participant.
