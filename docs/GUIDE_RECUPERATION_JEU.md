# Mafia Experience — Guide de récupération du jeu

## Pourquoi ce module existe

Le moteur d'automatisation exécute les étapes planifiées depuis Supabase Cron. Une étape est retentée automatiquement jusqu'à trois fois. Après trois échecs, son statut passe à `failed` et les étapes suivantes restent bloquées tant que cette erreur n'est pas traitée.

Le tableau Admin ajoute maintenant trois niveaux de récupération :

1. **Réessayer l'étape en échec** : remet la première étape `failed` à `pending`. Il faut mettre l'automatisation en pause avant l'opération. Les étapes suivantes sont décalées de la même durée afin de conserver leur ordre. Après vérification, l'administrateur reprend l'automatisation.
2. **Réinitialiser ce groupe** : pendant un événement `live`, remet à zéro uniquement les votes et l'état des missions des quatre membres du groupe choisi. Les quatre participants, leurs rôles, leur code joueur, les indices et les quatre autres groupes sont conservés. L'automatisation doit être en pause. Cette commande ne rembobine pas le calendrier global ni la publication des indices.
3. **Redémarrer toute la partie** : demande une nouvelle date/heure future. Supprime les votes de l'événement, remet les missions à `pending`, dépublie uniquement les indices prévus par le calendrier, ferme le vote, retire la révélation finale et replace l'événement en `draft`. Les 20 comptes, les cinq groupes, les membres de chaque groupe et les attributions de rôles sont conservés. Toutes les étapes non annulées du calendrier sont replacées en `pending` et décalées pour commencer à la nouvelle heure.

Les anciennes lignes des étapes annulées et l'historique `event_recovery_log` sont conservés à des fins de diagnostic.

## Déployer le correctif Supabase

Cette mise à jour ajoute une migration :

`supabase/migrations/202612110001_game_recovery_controls.sql`

Appliquer cette migration **une seule fois** sur le projet Supabase qui contient déjà les migrations jusqu'à `202612100003_official_groups_and_capacity_20.sql` :

1. Supabase Dashboard → SQL Editor → New query.
2. Ouvrir le fichier SQL ci-dessus dans VS Code et copier tout son contenu.
3. Coller le fichier complet dans une nouvelle requête SQL.
4. Cliquer sur Run et vérifier `Success`.

Ne réexécute pas les anciennes migrations initiales. Cette migration est additive ; elle ne supprime ni utilisateurs, ni inscriptions, ni groupes, ni rôles.

## Déployer le frontend

Inclure les fichiers mis à jour du dossier `src/` ainsi que la nouvelle migration dans le dépôt GitHub. Ne jamais téléverser `.env.local`, `node_modules/`, `dist/` ou `supabase/.temp/`. Vercel/Netlify doit reconstruire l'application à partir du code mis à jour.

## Procédure recommandée pendant un incident

1. Ouvrir Admin → Automatisation.
2. Cliquer sur **Pause d'urgence** et attendre la fin de toute étape Cron déjà en cours (le worker tourne chaque minute).
3. Si une étape est `Échec`, utiliser **Réessayer l'étape en échec**. Vérifier les logs et l'état de la progression, puis cliquer sur **Reprendre l'automatisation**.
4. Si un seul groupe est touché et que les résultats finaux ne sont pas publiés, utiliser **Réinitialiser ce groupe** dans sa carte. La commande efface ses votes et remet ses missions à zéro ; elle ne touche pas aux autres groupes.
5. Si l'incident concerne toute la partie, utiliser **Redémarrer toute la partie**, choisir une nouvelle heure au moins une minute dans le futur, puis confirmer. Le calendrier repart à cette heure avec les mêmes participants, groupes et rôles.

## Important — limites du modèle actuel

Le calendrier est global à l'événement. La récupération d'un seul groupe réinitialise seulement ses votes et sa progression de missions ; elle ne lui donne pas une horloge ou des phases indépendantes des autres groupes. Pour redémarrer une phase complète à des heures différentes pour chaque groupe, il faudrait faire évoluer le modèle de données vers un moteur de phases par groupe.

## Tests à faire sur un événement de test

- Déclencher une erreur de test sur une étape et vérifier qu'elle devient `failed` après trois tentatives.
- Mettre en pause, réessayer l'étape et vérifier que son statut revient à `pending`, que les étapes ultérieures sont décalées et que la reprise exécute les étapes dans le bon ordre.
- Dans un événement `live`, réinitialiser un groupe et vérifier que ses votes sont supprimés et ses missions remises à `pending`, alors que les quatre autres groupes restent inchangés.
- Redémarrer l'événement complet avec une nouvelle heure future ; vérifier `events.status = 'draft'`, `event_settings.voting_open = false`, `results_published = false`, cinq groupes `ready`, 20 participants et 20 rôles de groupe inchangés, ainsi que toutes les étapes actives `pending`.
- Vérifier que les indices prévus par le calendrier sont de nouveau non publiés, puis qu'ils sont republiés à leurs heures décalées.
