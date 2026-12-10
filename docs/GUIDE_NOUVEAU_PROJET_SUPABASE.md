# Créer une nouvelle base Supabase — Mafia Experience

Ce guide concerne une **base PostgreSQL neuve** pour Mafia Experience. Chaque projet Supabase possède sa propre base PostgreSQL : créer un nouveau projet crée donc une nouvelle base. Le projet Supabase contient aussi Auth, Storage, Realtime et les Edge Functions.

> Important : ce dossier contient six migrations. Sur un nouveau projet vide, il faut appliquer les six migrations dans l'ordre chronologique. Ne lance pas `db reset --remote` : cette commande détruit la base distante.

## 1. Créer le nouveau projet

1. Ouvre le [Supabase Dashboard](https://supabase.com/dashboard).
2. Clique sur **New project**.
3. Choisis ton organisation et donne un nom, par exemple `mafia-experience-2030`.
4. Choisis une région proche de tes utilisateurs parmi les régions proposées.
5. Crée un mot de passe de base de données fort et conserve-le dans un gestionnaire de mots de passe. Ne le place jamais dans le frontend ou dans Git.
6. Attends que le projet soit prêt.

Récupère ensuite :

- le **Project URL** dans les paramètres/API du projet ;
- la **Publishable key** du projet (elle commence généralement par `sb_publishable_`) ;
- le **Project Reference** depuis l'URL du Dashboard : `/project/<PROJECT_REF>/...`.

Ne récupère pas la clé **Secret** pour le frontend. Le code React attend le nom de variable `VITE_SUPABASE_ANON_KEY`, même si la valeur fournie par Supabase est désormais une Publishable key.

## 2. Configurer le Frontend local

À la racine du dossier, crée `.env.local` en copiant `.env.example`, puis renseigne les valeurs du nouveau projet :

```env
VITE_SUPABASE_URL=https://ydcprufvwldjkufssxsh.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_eZ7RcnvcmwRB9RO87Rf34g_3iwG2cbX
VITE_APP_URL=http://localhost:5173
```

Les valeurs ci-dessus correspondent au nouveau projet Supabase communiqué. La clé `sb_publishable_...` est une clé publique destinée au frontend ; la sécurité des données doit être assurée par les politiques RLS. Ne place jamais une clé `sb_secret_...` ou `service_role` dans le frontend. Ne partage pas `.env.local` et ne le commit pas dans Git.

Installe les dépendances et démarre le frontend :

```powershell
npm install
npm run dev
```

## 3. Lier le dossier au nouveau projet Supabase

Ouvre un terminal à la racine du dossier du projet et installe le CLI localement :

```powershell
npm install --save-dev supabase
npx supabase login
npx supabase link --project-ref ydcprufvwldjkufssxsh
```

Remplace `ydcprufvwldjkufssxsh` par le Project Reference du nouveau projet.

## 4. Appliquer les six migrations sur la base vide

Vérifie les migrations et prévisualise exactement ce que le CLI va appliquer :

```powershell
npx supabase migration list --remote
npx supabase db push --dry-run --remote
```

Sur une base neuve sans migration préalable, le `dry-run` doit présenter ces six fichiers, dans cet ordre :

1. `202612060001_initial_schema.sql`
2. `202612070001_qr_invitation_auto_roles.sql`
3. `202612070002_full_automation_bilingual.sql`
4. `202612080001_fix_assigned_role_visibility.sql`
5. `202612080002_shared_event_qr_registration.sql`
6. `202612100003_official_groups_and_capacity_20.sql`

Vérifie que le CLI cible bien le **nouveau** Project Reference. Si le `dry-run` liste d'autres migrations, ou si le projet n'est pas le bon, arrête-toi et ne pousse rien.

Si les six migrations apparaissent dans l'ordre attendu, applique-les :

```powershell
npx supabase db push --remote
```

Les migrations créent les tables, relations, politiques RLS, bucket privé `memories`, automatisation Cron, QR partagé, limite de 20 participants et gestion des groupes. La dernière migration ajoute les cinq groupes et les quatre rôles officiels. Le script ne crée pas les comptes Admin et Participant à ta place.

### Si la migration Cron échoue

La migration `202612070002_full_automation_bilingual.sql` installe `pg_cron` et programme le job `mafia-event-automation-every-minute`. Si Supabase signale que l'extension n'est pas activée ou disponible, ouvre **Integrations → Cron** dans le Dashboard, active le module Cron, puis relance le `db push`. Ne réinitialise pas la base distante.

## 5. Créer le premier compte administrateur

1. Ouvre le site local (`http://localhost:5173/register`) ou le site Vercel.
2. Inscris-toi avec l'adresse qui doit devenir l'administrateur.
3. Si la confirmation e-mail est activée, confirme l'adresse.
4. Dans Supabase → **SQL Editor**, exécute la requête ci-dessous en remplaçant `ADMIN_EMAIL` par l'adresse exacte du compte que tu viens de créer :

```sql
update public.profiles p
set app_role = 'admin'
where p.id = (
  select u.id
  from auth.users u
  where lower(u.email) = lower('ADMIN_EMAIL')
)
returning p.id, p.full_name, p.app_role;
```

La requête doit retourner une ligne avec `app_role = admin`. Chaque nouvelle inscription est créée avec le rôle `participant` par défaut ; il faut promouvoir explicitement le compte organisateur.

## 6. Créer le premier événement

L'Admin Dashboard actuel affiche un message si aucun événement n'existe ; la création initiale de l'événement se fait donc une fois dans le SQL Editor. Remplace `ADMIN_EMAIL` par la même adresse administrateur :

```sql
insert into public.events (title, description, status, created_by)
select
  'Mafia Experience — Edition 2030',
  'Une expérience événementielle interactive, connectée et immersive.',
  'draft',
  p.id
from public.profiles p
join auth.users u on u.id = p.id
where lower(u.email) = lower('ADMIN_EMAIL')
  and p.app_role = 'admin'
returning id, title, status;
```

La création de l'événement déclenche automatiquement la création des paramètres et des quatre rôles officiels : Mafia, Citoyen, Docteur et Enquêteur. Vérifie-les avec :

```sql
select name, role_code, name_ar
from public.roles
where event_id = 'PASTE_EVENT_UUID_HERE'
order by name;
```

Remplace `PASTE_EVENT_UUID_HERE` par l'UUID retourné par l'insertion précédente.

## 7. Déployer les Edge Functions du QR partagé

Dans le terminal, à la racine du projet et après le `supabase link` :

```powershell
npx supabase functions deploy create-event-access --project-ref ydcprufvwldjkufssxsh --yes
npx supabase functions deploy redeem-event-access --project-ref ydcprufvwldjkufssxsh --yes
```

Remplace le placeholder par le Project Reference du nouveau projet. Les fonctions utilisent les variables Supabase côté serveur. N'ajoute jamais une clé `sb_secret_...` ou `service_role` dans `.env.local`, Vercel ou le code React.

Les fonctions `create-invitation` et `redeem-invitation` sont conservées pour le parcours nominatif historique ; elles ne sont pas nécessaires au QR partagé principal. Tu peux les déployer uniquement si tu souhaites garder ce parcours :

```powershell
npx supabase functions deploy create-invitation --project-ref ydcprufvwldjkufssxsh --yes
npx supabase functions deploy redeem-invitation --project-ref ydcprufvwldjkufssxsh --yes
```

## 8. Configurer Supabase Auth et Vercel

Dans Supabase → **Authentication → URL Configuration** :

- **Site URL** : `https://mafia-experience.vercel.app` (remplace par ton vrai domaine de production si différent).
- **Redirect URLs** : ajoute `https://mafia-experience.vercel.app/**` et `http://localhost:5173/**`.

Dans Vercel → Project → Settings → Environment Variables, remplace les anciennes valeurs par celles du nouveau projet :

| Key | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://ydcprufvwldjkufssxsh.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | La Publishable key `sb_publishable_...` fournie pour le nouveau projet |
| `VITE_APP_URL` | URL publique exacte du site |

Applique les variables à **Production** (et Preview/Development si tu les utilises), sauvegarde puis lance un nouveau déploiement Vercel.

## 9. Créer le QR et générer les groupes

1. Connecte-toi avec le compte administrateur.
2. Ouvre `/admin` : l'événement doit apparaître.
3. Le déclencheur de création d'événement doit avoir créé les quatre rôles officiels.
4. Prépare les missions françaises et arabes, puis crée le QR partagé.
5. Les participants s'inscrivent avec leurs propres comptes. La base limite les inscriptions à 20.
6. Lorsque 20 participants sont inscrits, clique sur **Générer les 5 groupes**.
7. Vérifie les groupes `GRP-001` à `GRP-005`, les joueurs `PLY-001` à `PLY-020` et une attribution de chaque rôle officiel par groupe.

Chaque rôle reste secret pour les autres participants. La génération des groupes réattribue les missions des participants d'après leurs rôles définitifs ; les définitions de missions ne sont pas supprimées.

## 10. Vérifications finales

- [ ] Le Project URL et la Publishable key du nouveau projet sont configurés dans `.env.local` et Vercel.
- [ ] Les six migrations figurent dans l'historique distant.
- [ ] Le bucket privé `memories` existe.
- [ ] Le job Cron `mafia-event-automation-every-minute` est programmé.
- [ ] Les deux Edge Functions du QR partagé sont déployées.
- [ ] Le compte organisateur a `app_role = admin`.
- [ ] Le premier événement existe et possède exactement quatre rôles officiels.
- [ ] Le QR partagé accepte au maximum 20 participants.
- [ ] Un test de groupe donne 5 groupes de 4 joueurs et 4 rôles par groupe.
- [ ] Les votes sont limités aux membres du même groupe.
- [ ] Les politiques RLS sont testées avec un Admin et plusieurs comptes Participant.

## Important — limites actuelles du moteur de jeu

La version préparée gère les inscriptions, la répartition en groupes, les identifiants, les rôles, les missions, les indices et les votes isolés par groupe. Les actions nocturnes du Docteur (protection), de l'Enquêteur (vérification secrète), la résolution de nuit et les éliminations restent à développer et tester séparément. Ne les considère pas comme actives simplement parce que les quatre rôles existent.
