# Mafia Experience — MVP technique

Application web de l'expérience événementielle phygitale « Mafia Experience by Tcheezebox Live 2030 ».

## 1. Fonctionnalités préparées

- Frontend React + Vite : Landing Page, Login/Register, invitations, espace administrateur et espace participant.
- Supabase : PostgreSQL, relations, Auth, RLS, fonctions RPC, Realtime et stockage privé des souvenirs.
- **QR Code commun (mode principal)** : un lien partagé accepte au maximum 20 comptes distincts ; le token aléatoire est stocké uniquement sous forme de hash SHA-256.
- **QR nominatif historique** : l'ancien parcours par invitation e-mail reste présent pour les liens déjà distribués.
- **Attribution automatique** : le QR partagé inscrit chaque participant dans la limite de 20 comptes et attribue un rôle provisoire parmi les quatre rôles officiels. Lorsque 20 participants sont inscrits, l'administrateur génère cinq groupes de quatre joueurs avec exactement un rôle de chaque type par groupe.
- Le QR Code ne contient jamais le rôle secret. Le rôle provisoire reste masqué ; l'identité définitive, le Role ID, le Group ID et le Player ID apparaissent après la génération des groupes.
- Jeu : missions, indices publiés, vote unique, résultats et notifications.
- **Photobooth participant** : filtres photo réellement appliqués à la caméra et au fichier final selon le rôle (`Mafia`, `Citoyen`, `Docteur`, `Enquêteur`), plus un mode photo de groupe avec signature Mafia Experience / Tcheezebox Live 2030 et code du groupe. Les photos restent privées dans les souvenirs du participant qui les enregistre.

## 2. Prérequis

- Node.js 20 ou plus récent.
- Un projet Supabase.
- Supabase CLI pour déployer les Edge Functions.
- Un compte GitHub et Vercel pour le déploiement public.

## 3. Lancer le Frontend en local

```bash
npm install
```

Copier `.env.example` vers `.env.local` à la racine du projet. Le fichier `.env.example` est déjà prérempli avec l’URL et la Publishable key du nouveau projet :

```env
VITE_SUPABASE_URL=https://ydcprufvwldjkufssxsh.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_eZ7RcnvcmwRB9RO87Rf34g_3iwG2cbX
VITE_APP_URL=http://localhost:5173
```

`VITE_SUPABASE_ANON_KEY` est le nom de variable attendu par ce Frontend. La valeur peut être la clé `sb_publishable_...` de Supabase. Ne jamais mettre une clé `sb_secret_...` ou `service_role` dans ce fichier.

Puis lancer :

```bash
npm run dev
```

Le site est disponible sur `http://localhost:5173`.

## 4. Préparer une nouvelle base Supabase

Chaque projet Supabase possède sa propre base PostgreSQL. Pour repartir proprement, crée un nouveau projet Supabase (ou utilise un projet réellement vide), puis suis le guide détaillé `docs/GUIDE_NOUVEAU_PROJET_SUPABASE.md`. Ne relie pas ce dossier à l'ancien projet par erreur.

Pour une base totalement neuve, les six migrations de `supabase/migrations/` doivent être appliquées dans l'ordre chronologique. La dernière migration `202612100003_official_groups_and_capacity_20.sql` ajoute la capacité de 20 participants, les 5 groupes et les quatre rôles officiels. Vérifie le `dry-run` avant d'appliquer. Ne lance pas `db reset --remote` : cette commande est destructive.

Après les migrations, crée le compte administrateur, attribue-lui `app_role = 'admin'`, puis crée l'événement initial avec le script SQL figurant dans le guide. À chaque nouvel événement, le déclencheur crée automatiquement les quatre rôles officiels.

## 5. Déployer les Edge Functions QR

Le projet conserve deux parcours Edge Functions :

- QR partagé (parcours principal) : `create-event-access` et `redeem-event-access`.
- Invitations nominatives historiques : `create-invitation` et `redeem-invitation`, conservées pour les anciens liens.

Les fonctions vérifient la session et les droits d'accès. La clé secrète Supabase reste côté serveur ; elle ne doit jamais être ajoutée au Frontend.

### Installer et lier Supabase CLI (Windows)

Dans le terminal VS Code, à la racine du projet :

```powershell
npm install --save-dev supabase
npx supabase login
npx supabase link --project-ref YOUR_NEW_PROJECT_REF
```

Le CLI npm utilise Node.js 20 ou plus récent. Alternative Windows officielle : installer le CLI via Scoop. Référence : https://supabase.com/docs/guides/local-development/cli/getting-started

### Déployer les fonctions du QR partagé

```powershell
npx supabase functions deploy create-event-access --project-ref YOUR_NEW_PROJECT_REF --yes
npx supabase functions deploy redeem-event-access --project-ref YOUR_NEW_PROJECT_REF --yes
```

Ne redéploie `create-invitation` et `redeem-invitation` que si tu utilises encore l'ancien parcours nominatif.

Supabase fournit automatiquement aux Edge Functions les variables serveur de projet, dont les clés `SUPABASE_PUBLISHABLE_KEYS` et `SUPABASE_SECRET_KEYS` (ou les variables historiques correspondantes). Les deux fonctions supportent les nouvelles clés et les anciennes. Ne copie jamais la clé `secret`/`service_role` dans le Frontend.

Documentation :
- Déploiement : https://supabase.com/docs/guides/functions/deploy
- Secrets : https://supabase.com/docs/guides/functions/secrets

## 6. Configurer les URLs Auth

Dans Supabase Dashboard → **Authentication → URL Configuration** :

- Ajouter `http://localhost:5173/**` dans les Redirect URLs pour les tests locaux.
- En production, définir `VITE_APP_URL=https://TON-DOMAINE-VERCEL` dans les variables d’environnement Vercel, puis redéployer. Si la variable n'est pas définie, l'application utilise le domaine courant. Les emails de confirmation utilisent cette URL publique et ne doivent jamais rediriger vers localhost.
- Après déploiement Vercel, ajouter `https://TON-DOMAINE-VERCEL/**`.
- Définir le Site URL de production sur le domaine Vercel.

La confirmation e-mail d'une inscription via QR commun revient sur `/join/{token}` ; une invitation nominative historique revient sur `/invite/{token}`.

## 7. Parcours d'inscription actuel

Le mode principal est le **QR Code commun** :

1. Déployer le site sur Vercel ou l'ouvrir depuis une URL accessible par téléphone.
2. Se connecter comme administrateur et ouvrir `/admin`.
3. Vérifier que les quatre rôles officiels sont présents.
4. Dans **QR Code commun**, cliquer sur **Créer le QR commun**.
5. Télécharger le QR (SVG) ou partager le lien.
6. Chaque participant scanne le même QR, crée son compte ou se connecte.
7. La base inscrit chaque compte une seule fois, dans la limite de 20 participants, et attribue un rôle provisoire parmi les quatre rôles officiels. Ce rôle reste masqué au participant.
8. Lorsque les 20 inscriptions sont terminées, l'administrateur génère les cinq groupes ; les rôles définitifs sont alors attribués avec exactement un rôle de chaque type par groupe.

Le QR commun expire après 30 jours. Un compte déjà inscrit qui rescane le QR ne consomme pas une nouvelle place. Un QR généré depuis `localhost` ne fonctionnera pas sur un téléphone qui n'est pas le même appareil.

### Ancien parcours nominatif (compatibilité)

Les écrans et Edge Functions `create-invitation` / `redeem-invitation` sont conservés pour les anciens liens nominatifs déjà distribués. Ils ne constituent plus le parcours principal de l'événement. Chaque invitation nominative est à usage unique et expire après 7 jours.

## 8. Déploiement Vercel

1. Pousser le dossier dans un dépôt GitHub.
2. Importer le dépôt dans Vercel.
3. Ajouter `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans les variables d'environnement Vercel.
4. Build command : `npm run build` ; Output directory : `dist`.
5. Ajouter le domaine Vercel dans Authentication → URL Configuration.
6. Redéployer après ajout des variables.

## 9. Vérifications QR avant l'événement

- [ ] Migration partagée `202612080002_shared_event_qr_registration.sql` présente dans le schéma distant.
- [ ] Migration officielle `202612100003_official_groups_and_capacity_20.sql` validée et appliquée.
- [ ] Edge Functions `create-event-access` et `redeem-event-access` déployées.
- [ ] URLs locales et Vercel configurées dans Supabase Auth.
- [ ] Frontend déployé sur un domaine accessible par smartphone.
- [ ] QR code créé pour une adresse e-mail de test.
- [ ] Inscription/connexion avec exactement cette adresse.
- [ ] Confirmation e-mail et redirection vers `/join/{token}` testées pour le QR commun (le parcours nominatif historique utilise `/invite/{token}`).
- [ ] Invitation passée à l'état redeemed dans Supabase.
- [ ] Entrée créée dans `event_participants`.
- [ ] Une ligne créée dans `participant_roles` avec un rôle provisoire non affiché avant la génération des groupes.
- [ ] Après génération, le rôle définitif et les missions correspondantes sont visibles dans l'espace personnel.
- [ ] Le même QR accepte plusieurs comptes distincts jusqu'à 20 inscriptions ; un compte déjà inscrit ne consomme pas une place supplémentaire.
- [ ] Expiration, capacité maximale et token invalide testés.

## 10. Limites connues

- **E-mail automatique :** le QR et le lien sont créés, mais leur envoi par e-mail nécessite la configuration d'un fournisseur transactionnel.
- **Photobooth participant :** la capture depuis la caméra du téléphone/ordinateur, les quatre filtres de rôle, le cadre de groupe signé et le stockage privé sont implémentés dans l’interface. L’intégration à une borne physique Tcheezebox (import automatique depuis la borne) nécessite toujours l’API/SDK ou le mode d’export officiel de Tcheezebox. Les photos de groupe enregistrées par un participant restent dans sa galerie privée et ne sont pas automatiquement partagées avec les trois autres membres.
- **Données personnelles :** les tests doivent utiliser des comptes de démonstration. Définir la politique de conservation, de suppression et de modération avant un événement réel.
- **Actions nocturnes :** les mécaniques d'action du Docteur (protection) et de l'Enquêteur (vérification secrète) restent à développer ; les rôles sont prêts mais ces actions ne sont pas encore pilotées par une interface dédiée.
- **Production :** tester les politiques RLS, les comptes Admin/Participant et les fonctions depuis deux téléphones/navigateurs avant la journée événementielle.

## 11. Full Automation + Français / العربية

La nouvelle version ajoute :

- Un moteur d'automatisation serveur utilisant Supabase Cron (job vérifié chaque minute).
- La programmation unique du démarrage, des publications d'indices, de l'ouverture/fermeture du vote, de la publication des résultats et de la clôture.
- Une pause d'urgence et une reprise qui décale les étapes restantes de la durée de pause.
- Le verrouillage des formulaires de rôles, missions et indices après programmation.
- Un sélecteur de langue Français / العربية avec mise en page RTL.
- Des champs arabes pour les titres et descriptions des événements, rôles, missions, indices et notifications. Les traductions arabes des personnages, missions actives et indices sont vérifiées et requises avant la programmation du scénario.

### Notes sur l'automatisation bilingue historique

Les migrations et fonctions historiques restent dans le dépôt pour documenter les versions précédentes. Sur une base Supabase existante, ne rejoue aucune migration historique à partir de ce README. Consulte `docs/GUIDE_AUTOMATISATION_FR_AR.md` pour les fonctions d'automatisation déjà en place et vérifie l'historique distant avant toute nouvelle migration.

## Inscription avec un QR commun (20 participants)

Le Dashboard Admin utilise un QR partagé limité à 20 comptes inscrits. Les rôles des nouvelles parties sont limités à quatre personnages officiels : Mafia, Citoyen, Docteur et Enquêteur. Après l'inscription des 20 participants, l'administrateur peut générer cinq groupes de quatre joueurs depuis le Dashboard. Chaque groupe reçoit un exemplaire de chacun des quatre rôles. Les rôles historiques restent en base pour préserver l'historique, mais ne sont plus proposés aux nouvelles parties.

Pour appliquer la mise à jour, lire `docs/GUIDE_QR_AUTOMATIQUE.md` et `docs/GUIDE_GROUPES_20_JOUEURS.md`. La migration `202612100003_official_groups_and_capacity_20.sql` est additive : elle conserve les anciennes lignes de rôles et archive les affectations précédentes avant une réattribution. Ne pas l'appliquer avant d'avoir vérifié la sauvegarde et l'état des migrations du projet Supabase distant.



## 12. Récupération du scénario (nouveau)

Le module de récupération permet de réessayer la première étape d'automatisation en échec, de réinitialiser uniquement les votes et missions d'un groupe, ou de redémarrer tout l'événement en conservant les 20 comptes, les cinq groupes et les rôles.

Avant de publier le frontend, appliquer une seule fois `supabase/migrations/202612110001_game_recovery_controls.sql` au projet Supabase existant. Le guide complet, les préconditions et les tests se trouvent dans `docs/GUIDE_RECUPERATION_JEU.md`.

Le QR partagé peut aussi être exporté en PNG, partagé via la feuille de partage native du téléphone et son lien peut être envoyé directement dans WhatsApp.
