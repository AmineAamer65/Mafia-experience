# Plan de tests — Mafia Experience

## A. Tests fonctionnels à effectuer par l'équipe

| ID | Scénario | Résultat attendu | Statut |
|---|---|---|---|
| F01 | Création d'un compte participant | Compte Auth créé et profil `participant` disponible | À tester |
| F02 | Connexion avec mauvais mot de passe | Message d'erreur, aucun accès privé | À tester |
| F03 | Ouverture `/admin` avec un participant | Redirection vers son espace, aucun accès admin | À tester |
| F04 | Ouverture `/participant` avec un administrateur | Redirection vers son espace admin | À tester |
| F05 | Création d'une invitation admin | QR/lien valide créé ; le token brut n'est pas stocké dans la base | À tester |
| F06 | Activation invitation | Participant relié à l'événement ; invitation inutilisable par un autre compte | À tester |
| F07 | Attribution des rôles | Un rôle est attribué par participant inscrit par le serveur | À tester |
| F08 | Lecture du rôle | Chaque participant voit son propre rôle uniquement | À tester |
| F09 | Publication d'un indice | Indice visible aux participants inscrits ; notification créée | À tester |
| F10 | Mise à jour d'une mission | Participant peut changer le statut de sa mission seulement | À tester |
| F11 | Vote | Vote accepté uniquement si ouvert, participant inscrit, cible valide et pas déjà voté | À tester |
| F12 | Résultats | Résultats invisibles avant publication et visibles après publication | À tester |
| F13 | Ajout d'une photo | Consentement requis ; fichier privé dans Storage | À tester |
| F14 | Realtime | Deux sessions voient les changements autorisés sans rechargement manuel | À tester |
| F15 | Responsive | Parcours vérifié sur petit écran et ordinateur | À tester |
| F16 | Filtre de rôle | Mafia, Citoyen, Docteur et Enquêteur produisent quatre rendus différents dans l’aperçu et dans le JPEG final | À tester |
| F17 | Photo de groupe | Mode disponible uniquement après attribution du groupe ; cadre exporté avec signature Tcheezebox et code du groupe | À tester |
| F18 | Téléchargement photo | Le participant peut télécharger le JPEG final avec son filtre ou son cadre | À tester |
| F19 | Confidentialité photo | Un participant ne peut lire que ses propres souvenirs ; une photo de groupe reste privée par défaut | À tester |
| F20 | Réessayer une étape en échec | La première étape `failed` redevient `pending` ; le calendrier est décalé sans changer l'ordre ; la reprise exécute les étapes restantes | À tester |
| F21 | Récupération d'un groupe | Seuls les votes et missions du groupe sélectionné sont réinitialisés ; membres, rôles et quatre autres groupes restent inchangés | À tester |
| F22 | Redémarrage complet | Les votes, missions terminées, publications planifiées et résultats sont réinitialisés ; 20 comptes, 5 groupes et rôles restent identiques | À tester |
| F23 | Journal de récupération | Chaque action d'administration est inscrite dans `event_recovery_log` | À tester |
| F24 | Export QR | QR téléchargé en PNG ; partage de l’image via la feuille native si prise en charge ; partage du lien via WhatsApp | À tester |

## B. Tests de sécurité RLS

Effectuer chaque test dans deux comptes distincts (Participant A, Participant B) et un compte Admin :

- Participant A ne doit pas lire le profil, rôle, missions ou souvenirs privés de B.
- Participant A ne doit pas lire les indices non publiés.
- Participant A ne doit pas créer ou modifier des indices, personnages, invitations ou paramètres de jeu.
- Participant A ne doit pas modifier son propre `app_role`.
- Participant A ne doit pas ouvrir les résultats avant leur publication.
- Participant A ne doit pas voter deux fois ou voter pour lui-même.
- Un accès Storage sans session ni URL signée valide ne doit pas révéler les photos.

## C. Tests utilisateurs

Exécuter le protocole du dossier académique auprès d'au moins trois personnes. Les résultats doivent être notés après les sessions ; ne pas préremplir les résultats.

## D. Tests de résilience à préparer

- Perte de connexion Wi-Fi pendant une mission.
- Indisponibilité temporaire de Supabase.
- Photobooth indisponible.
- Permission caméra refusée ou caméra absente.
- Filtre de rôle affiché avant attribution (le mode individuel doit rester bloqué).
- Photo de groupe demandée avant attribution d’un Group ID (le mode groupe doit rester bloqué).
- QR Code expiré ou déjà utilisé.
- Participant qui refuse le partage de photo.

Pour le pilote, prévoir des cartes mission et indices imprimées, un registre de participation et une feuille de vote de secours.
