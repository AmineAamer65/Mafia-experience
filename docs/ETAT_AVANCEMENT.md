# État d'avancement — Mafia Experience

## Nouveau projet Supabase — à configurer

L'ancienne base Supabase a été supprimée par l'utilisateur. Les validations de l'ancienne instance ne s'appliquent pas au nouveau projet. À ce stade, aucune migration n'a été exécutée sur la nouvelle base depuis cette archive.

- [ ] Créer ou sélectionner le nouveau projet Supabase.
- [ ] Configurer `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` et `VITE_APP_URL` dans `.env.local` et Vercel.
- [ ] Installer Supabase CLI, se connecter et lier le nouveau `project-ref`.
- [ ] Vérifier le `dry-run`, puis appliquer les six migrations dans l'ordre.
- [ ] Déployer `create-event-access` et `redeem-event-access`.
- [ ] Configurer Auth → URL Configuration.
- [ ] Créer le premier compte, puis le promouvoir en `admin`.
- [ ] Créer l'événement initial et vérifier les quatre rôles automatiques.
- [ ] Tester le QR partagé, la limite de 20 participants et la génération des cinq groupes.
- [ ] Vérifier le job Cron et les politiques RLS avec plusieurs comptes.

## Fonctionnalités présentes dans le code préparé

- React + Vite : Landing Page, Login/Register, récupération du mot de passe, espaces Admin et Participant.
- Supabase : Auth, PostgreSQL, RLS, RPC, Realtime, Storage privé et Edge Functions.
- QR partagé : inscription jusqu'à 20 comptes distincts ; le token brut n'est pas stocké en base.
- Rôles officiels pour les nouvelles parties : Mafia, Citoyen, Docteur et Enquêteur.
- Groupes : 5 groupes de 4 joueurs, avec `GRP-001` à `GRP-005`, joueurs `PLY-001` à `PLY-020` et codes de rôle stables.
- Les anciennes définitions de rôles ne sont pas supprimées par la migration officielle.
- Génération des groupes : les affectations de missions provisoires de l'événement en préparation sont recalculées à partir des rôles définitifs ; les définitions de missions ne sont pas supprimées.
- Interface française/arabe, champs bilingues et mise en page RTL.
- Photobooth participant : quatre filtres réels liés aux `role_code`, capture webcam/fichier, cadre de groupe signé Tcheezebox, prévisualisation et téléchargement ; photos enregistrées dans la galerie privée du participant. Tests caméra/permissions/appareils encore à effectuer.
- Automatisation de scénario préparée avec Supabase Cron.

## Migrations à appliquer sur une base neuve

1. `202612060001_initial_schema.sql`
2. `202612070001_qr_invitation_auto_roles.sql`
3. `202612070002_full_automation_bilingual.sql`
4. `202612080001_fix_assigned_role_visibility.sql`
5. `202612080002_shared_event_qr_registration.sql`
6. `202612100003_official_groups_and_capacity_20.sql`

Toujours vérifier `npx supabase db push --dry-run --remote` avant `npx supabase db push --remote`. Ne pas utiliser `db reset --remote` pour le déploiement initial.

## Limites fonctionnelles à ne pas présenter comme terminées

- Les actions nocturnes du Docteur (protection) et de l'Enquêteur (vérification secrète), la résolution de nuit et les éliminations restent à développer et tester séparément.
- Le moteur d'automatisation est piloté par le calendrier préparé par l'organisateur ; il ne s'agit pas d'un maître du jeu IA improvisant en temps réel.
- L'envoi automatique d'e-mails nécessite un fournisseur transactionnel.
- La récupération directe des photos depuis la borne physique Tcheezebox nécessite son API/SDK ou son export officiel.
- Le build Vite et l'ensemble des flux Supabase n'ont pas été exécutés sur une nouvelle instance dans l'environnement de préparation.

Pour créer et configurer le nouveau projet, suivre `docs/GUIDE_NOUVEAU_PROJET_SUPABASE.md`.
