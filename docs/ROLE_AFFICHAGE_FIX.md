# Correctif — affichage du rôle participant

## Pourquoi le rôle ne s'affichait pas

La politique RLS `roles_select_admin_or_assigned` comparait `pr.role_id = id` sans qualifier la colonne `id`. Les deux tables (`roles` et `participant_roles`) possèdent une colonne `id`, ce qui pouvait faire résoudre la référence vers la table interne et masquer le rôle même si `participant_roles` contenait bien l'affectation.

## Action à faire une seule fois dans Supabase

1. Ouvrir le projet Supabase utilisé par Mafia Experience.
2. Aller dans **SQL Editor** puis **New query**.
3. Copier le contenu de `supabase/migrations/202612080001_fix_assigned_role_visibility.sql`.
4. Cliquer sur **Run**.
5. Recharger le Dashboard Participant. Le rôle doit apparaître dans la carte d'identité et dans le filtre du Photobooth.

## Correctif frontend associé

Le Dashboard Participant charge maintenant l'événement auquel le compte est réellement inscrit (et privilégie celui pour lequel un rôle a déjà été attribué), au lieu de prendre le dernier événement créé globalement.

Aucune donnée de participant, rôle ou mission n'est supprimée ni réattribuée.
