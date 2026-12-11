# Déployer le module Game Recovery — Mafia Experience

## Ce que contient cette mise à jour

- `src/pages/AdminDashboard.jsx` : panneau Centre de récupération toujours visible dans l'Admin Dashboard. Les actions deviennent disponibles après programmation du calendrier.
- `src/lib/api.js` : appels RPC pour réessayer une étape, réinitialiser un groupe et redémarrer la partie.
- `src/context/LanguageContext.jsx` : libellés français/arabe du module.
- `src/styles.css` : styles du panneau et des actions.
- `supabase/migrations/202612110001_game_recovery_controls.sql` : table d'audit et trois RPC sécurisées.

## Comportement attendu

1. **Réessayer une étape en échec** : visible uniquement si une étape automatique est en statut `failed`. L'automatisation est mise en pause et la première étape échouée est reprogrammée ; les étapes suivantes sont décalées pour garder leur ordre.
2. **Réinitialiser ce groupe** : bouton visible sur une carte de groupe quand l'événement est `live`, que l'automatisation est activée et que la révélation finale n'a pas été publiée. Les votes et missions du seul groupe sont réinitialisés ; les participants, groupes, rôles et autres groupes sont conservés. L'automatisation reste en pause.
3. **Redémarrer toute la partie** : disponible quand un plan d'automatisation existe. Le nouvel horaire est demandé ; votes, progression des missions et publication des indices programmés sont réinitialisés. Les comptes, les 5 groupes et les attributions de rôles sont conservés.

Le panneau est désormais visible même si aucun calendrier n'a encore été programmé ; dans ce cas, il affiche une explication au lieu de masquer la fonctionnalité.

## Étape A — Supabase

Appliquer `supabase/migrations/202612110001_game_recovery_controls.sql` une seule fois sur le projet Supabase utilisé par le site, après les migrations de base et de groupes.

Si ce SQL a déjà été exécuté avec succès, ne le recoller pas. Vérifier les objets avec :

```sql
select
  to_regclass('public.event_recovery_log') as recovery_log,
  to_regprocedure('public.retry_failed_event_automation_step(uuid)') as retry_rpc,
  to_regprocedure('public.reset_event_group_progress(uuid,uuid)') as group_reset_rpc,
  to_regprocedure('public.restart_event_automation(uuid,timestamp with time zone)') as restart_rpc;
```

Les quatre résultats doivent être non NULL.

## Étape B — GitHub

Remplacer ces fichiers dans le dépôt, en gardant les mêmes chemins :

- `src/pages/AdminDashboard.jsx`
- `src/lib/api.js`
- `src/context/LanguageContext.jsx`
- `src/styles.css`
- Ajouter `supabase/migrations/202612110001_game_recovery_controls.sql`

Ne pas envoyer `.env.local`, `node_modules/` ou `dist/`. Le fichier `.env.local` reste uniquement sur le PC. Conserver le `.gitignore` du projet.

Créer un commit sur la branche de production (`main`, si c'est celle reliée à l'hébergement).

## Étape C — Vercel ou Netlify

Attendre le déploiement automatique du commit GitHub et vérifier le statut `Ready` / `Published`. Si le dépôt n'est pas relié à l'hébergement, il faut lancer le déploiement depuis le service utilisé.

Après déploiement, faire un rechargement forcé (`Ctrl+Shift+R`). Ouvrir l'Admin Dashboard et vérifier le panneau `Centre de récupération`.

## Tests à faire avec des comptes de test

- Programmer un calendrier futur : le panneau apparaît avec les options de reprise.
- Tester `Pause d'urgence` puis `Reprendre`.
- Simuler une étape en échec seulement dans un environnement de test, puis vérifier le bouton `Réessayer l'étape en échec`.
- En jeu `live`, avec l'automatisation en pause, vérifier `Réinitialiser ce groupe` sur un seul groupe.
- Tester le redémarrage complet sur un événement de test ayant 20 participants, 5 groupes et 4 rôles par groupe.

Ne pas tester un redémarrage complet sur l'événement réel sans sauvegarde et sans prévenir les participants.
