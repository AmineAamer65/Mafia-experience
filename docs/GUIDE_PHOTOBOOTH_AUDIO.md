# Guide — Musique automatique et Photobooth participant

## Musique à l'arrivée

- Le lecteur tente de démarrer la piste dès l'ouverture du site.
- La musique continue entre les pages car le lecteur est placé au niveau global de l'application.
- Le réglage de son est conservé dans le navigateur.
- Si le navigateur bloque la lecture sonore automatique, le premier clic/toucher dans le site lance la musique. L'icône haut-parleur signale cette action.
- L'utilisateur peut désactiver la musique avec le bouton haut-parleur.

> Limite navigateur : Chrome, Safari et les navigateurs mobiles peuvent bloquer l'autoplay avec son avant une interaction. Le site ne peut pas contourner cette règle.

## Photobooth dans l’espace participant

Le bloc **Photobooth secret** est intégré au tableau de bord participant et comporte deux modes :

1. **Filtre de mon rôle** : le filtre est choisi à partir du `role_code` privé du participant. Chaque rôle dispose d’un rendu dédié appliqué à l’aperçu vidéo et à l’image finale :
   - Mafia : contraste renforcé et dominante rouge/noir (`ROLE-MAFIA`).
   - Citoyen : rendu naturel et lumineux (`ROLE-CITIZEN`).
   - Docteur : rendu clair avec dominante vert doux (`ROLE-DOCTOR`).
   - Enquêteur : rendu cinématique bleu/noir (`ROLE-INVESTIGATOR`).
2. **Photo de groupe** : le participant peut photographier son groupe avec un cadre portant la signature **MAFIA EXPERIENCE — TCHEEZEBOX LIVE 2030**, le code du groupe et la mention « ONE NIGHT · FOUR ROLES · ONE STORY ». Ce mode est activé après l’attribution du groupe.

Les effets sont appliqués à la caméra en direct et intégrés à l’image exportée. Une image choisie depuis le téléphone reçoit le même traitement. Le participant peut prévisualiser, reprendre, supprimer ou télécharger la photo avant de l’enregistrer.

### Conditions d’utilisation et confidentialité

- La caméra nécessite une autorisation explicite du navigateur.
- La caméra nécessite HTTPS sur un site publié (ou `localhost` en développement).
- Le filtre individuel n’est disponible qu’après l’attribution du rôle officiel.
- La photo de groupe n’est disponible qu’après l’attribution du groupe.
- L’enregistrement dans Supabase Storage nécessite une case de consentement.
- Les images sont enregistrées dans le bucket privé `memories`, sous le compte du participant. Même en mode photo de groupe, la photo reste dans les souvenirs privés du participant qui l’a enregistrée ; elle n’est pas automatiquement visible par les trois autres membres.
- Le participant peut télécharger le fichier avec le cadre de marque avant ou après son enregistrement.
