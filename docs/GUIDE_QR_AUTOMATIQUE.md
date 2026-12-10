# Guide — QR Code commun et inscription automatique (20 participants)

Le mode principal utilise **un seul QR Code partagé**. L'organisateur ne saisit plus les e-mails des participants dans le Dashboard. Chaque participant scanne le QR, crée son propre compte ou se connecte et réserve une place parmi les 20 disponibles. Un rôle provisoire est utilisé en attendant la génération des groupes ; le participant ne le voit pas. Après 20 inscriptions, l'administrateur génère les cinq groupes et chaque joueur reçoit son rôle définitif ainsi que les missions correspondantes.

## 1. Appliquer les migrations SQL

### Base Supabase totalement neuve

À la racine du projet, après `npx supabase login` et `npx supabase link --project-ref YOUR_NEW_PROJECT_REF`, vérifie la liste puis prévisualise :

```powershell
npx supabase migration list --remote
npx supabase db push --dry-run --remote
```

Sur une base neuve sans migrations appliquées, le `dry-run` doit lister les six fichiers du dossier `supabase/migrations/`, dans l'ordre chronologique :

1. `202612060001_initial_schema.sql`
2. `202612070001_qr_invitation_auto_roles.sql`
3. `202612070002_full_automation_bilingual.sql`
4. `202612080001_fix_assigned_role_visibility.sql`
5. `202612080002_shared_event_qr_registration.sql`
6. `202612100003_official_groups_and_capacity_20.sql`

Relis la liste. Si elle correspond à ces six fichiers et cible bien le nouveau projet, applique :

```powershell
npx supabase db push --remote
```

Ne lance pas `npx supabase db reset --remote` : cette commande détruit et reconstruit la base distante. Si le projet est déjà partiellement configuré ou affiche des migrations appliquées, arrête-toi et vérifie l'historique avant de pousser.

### Base déjà utilisée

Ne rejoue pas les cinq migrations historiques. Compare d'abord l'historique distant, les tables et les colonnes. Applique uniquement une migration additive après sauvegarde et revue.

## 2. Déployer les deux Edge Functions

À la racine du projet, dans le terminal VS Code / PowerShell :

```powershell
npx supabase login
npx supabase link --project-ref YOUR_NEW_PROJECT_REF
npx supabase functions deploy create-event-access --project-ref YOUR_NEW_PROJECT_REF --yes
npx supabase functions deploy redeem-event-access --project-ref YOUR_NEW_PROJECT_REF --yes
```

Les fonctions utilisent les variables serveur Supabase (`SUPABASE_URL`, publishable/anon key et service role key). **Ne place jamais la clé `service_role` dans `.env.local`, dans le frontend ou dans Git.**

Les anciennes fonctions `create-invitation` et `redeem-invitation` restent présentes pour les liens individuels déjà créés ; le nouveau Dashboard utilise les fonctions `create-event-access` et `redeem-event-access`.

## 3. Configurer les URL de confirmation Supabase

Dans Supabase → Authentication → URL Configuration, ajouter les URL de redirection autorisées :

- `http://localhost:5173/**` pour les tests locaux ;
- `https://TON-DOMAINE-VERCEL/**` pour le site publié.

Le QR destiné aux téléphones doit être généré depuis le domaine publié, pas depuis `localhost`.

## 4. Générer le QR unique depuis l'Admin

1. Se connecter avec un compte administrateur.
2. Ouvrir `/admin`.
3. Vérifier que les rôles et les missions sont configurés.
4. Dans **QR Code commun**, cliquer sur **Créer le QR commun**.
5. Télécharger le QR (SVG), ou copier le lien, puis le partager aux 20 participants.

Le code commun est valable 30 jours et accepte au maximum **20 comptes inscrits** pour cet événement. Un seul code actif est autorisé par événement. Régénérer le QR désactive immédiatement le lien précédent. Télécharger et conserver le QR généré avant de fermer la session Admin.

## 5. Parcours des participants

1. Chaque personne scanne le même QR Code.
2. La personne choisit **Créer un compte** ou **Connexion**.
3. Lors d'une nouvelle inscription, elle saisit son propre nom, son e-mail et son mot de passe. Aucun e-mail ne doit être pré-enregistré par l'organisateur.
4. Si la confirmation d'e-mail est activée dans Supabase, elle confirme son adresse puis revient sur le lien QR.
5. Le serveur vérifie le code, le statut de l'événement et les places disponibles ; la base refuse toute inscription active au-delà de 20 participants.
6. PostgreSQL inscrit le compte et attribue un rôle provisoire parmi les quatre rôles officiels. Ce rôle provisoire n'est pas présenté comme le rôle définitif.
7. Après 20 inscriptions, l'administrateur génère les cinq groupes ; la base attribue un rôle définitif de chaque type dans chaque groupe et archive les anciennes affectations.
8. Le participant voit son groupe, son Player ID et son rôle définitif après la génération des groupes. Avant cette étape, le rôle provisoire est masqué dans son espace.
9. Les missions correspondant au rôle définitif (et les missions ouvertes à tous) sont affichées dans l'espace participant.

Un compte déjà inscrit qui rescane le QR conserve sa place et son affectation provisoire ; il ne consomme pas une deuxième place. Le rôle définitif est établi lors de la génération des groupes. À partir de 20 inscriptions actives, toute nouvelle inscription est refusée.

## 6. Test avant l'événement

- Générer un seul QR depuis le domaine Vercel.
- Créer 2 ou 3 comptes de test avec des e-mails distincts.
- Vérifier dans `event_participants` que chaque compte apparaît une seule fois.
- Avant la génération des groupes, vérifier qu'une affectation provisoire existe sans être affichée dans l'espace participant.
- Après la génération, vérifier qu'il existe exactement une Mafia, un Citoyen, un Docteur et un Enquêteur par groupe.
- Vérifier dans `participant_missions` que les missions ouvertes à tous et celles correspondant au rôle définitif sont présentes.
- Rescanner le même QR avec le même compte : il doit conserver le rôle.
- Pour tester le plafond, ne pas créer de faux comptes en production ; le contrôle SQL refuse les inscriptions au-delà de 20.

## Sécurité et limites

- La table `event_access_codes` n'est pas lisible par les comptes navigateur ; les Edge Functions utilisent le rôle serveur.
- Les tokens sont générés aléatoirement et stockés uniquement sous forme de hash.
- Le QR partagé est un lien d'accès : ne le publie pas sur un réseau public avant l'événement.
- La limite est calculée sur les participants dont le statut est `registered`. Un participant retiré (`withdrawn`) ne compte plus dans les 20 places.
- Le déploiement du ZIP ne modifie pas automatiquement le projet Supabase : il faut exécuter la migration SQL et déployer les Edge Functions une seule fois.


## 7. Groupes et rôles officiels

La nouvelle configuration est de 20 participants répartis en cinq groupes de quatre. Chaque groupe contient exactement une Mafia, un Citoyen, un Docteur et un Enquêteur. Les codes de groupe sont `GRP-001` à `GRP-005` ; les codes participants sont `PLY-001` à `PLY-020`.

Dans le Dashboard Admin, le bouton **Générer les 5 groupes** n'est activé que lorsque les 20 participants sont inscrits, que les quatre rôles officiels existent et que l'événement est encore en préparation. La génération est atomique et ne peut être relancée automatiquement pour le même événement. Les affectations antérieures sont archivées dans `participant_role_assignment_history` avant la mise à jour des rôles courants.

Les votes sont limités aux participants du même groupe. Les anciens rôles restent dans `roles` pour préserver l'historique, mais la nouvelle interface n'utilise que les quatre rôles officiels.

**Déploiement :** la migration SQL et les Edge Functions doivent être appliquées/déployées sur Supabase séparément. Le ZIP seul ne modifie pas la base distante.
