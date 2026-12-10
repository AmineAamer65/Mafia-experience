# Mise à jour — Mafia Experience

## Changements inclus

- Identité visuelle noir / rouge, avec accents rouges plus visibles.
- Animations légères sur l'interface et les boutons principaux.
- Effet sonore court sur les boutons (Web Audio).
- Musique d'ambiance suspense originale, en boucle, active sur toutes les pages et conservée pendant la navigation.
- Bouton son activé/désactivé dans l'en-tête : il contrôle à la fois la musique et les effets sonores. Le choix est mémorisé sur l'appareil.
- Menu hamburger pour accéder à la navigation sur les petits écrans.
- Ajustements responsive pour les pages publiques, connexion/inscription, invitation, dashboards Admin et Participant, formulaires et cartes.
- Récupération de l'identité du participant en deux requêtes (`participant_roles`, puis `roles`) au lieu d'une relation imbriquée.

## Lancer le projet

1. Décompresser le ZIP.
2. Conserver/copier le fichier `.env.local` personnel de l'ancien projet dans le dossier racine du nouveau projet. Il ne doit pas être partagé publiquement.
3. Si aucun `.env.local` n'existe, copier `.env.example` vers `.env.local` et renseigner les variables Supabase.
4. Dans le terminal du dossier du projet :

```bash
npm install
npm run dev
```

## Son

La musique et les effets sonores sont désactivés par défaut. Appuyer sur l'icône haut-parleur dans l'en-tête pour les activer ou les couper. La musique suspense originale dure environ 36 secondes et se répète en boucle douce à faible volume. Elle est instrumentale, sans narration, avec nappes sombres, pulsations, montées de tension et impacts cinématiques inspirés de la vidéo de référence. Le lecteur audio est partagé au niveau global de l'application : la musique continue pendant les changements de page.

Les navigateurs bloquent souvent la lecture automatique. C'est pourquoi la musique démarre uniquement après le clic volontaire sur le bouton son. Le choix est mémorisé sur l'appareil.

## Vérification

Les fichiers JavaScript/JSX et CSS ont passé une vérification syntaxique. Le build Vite de production n'a pas pu être exécuté dans l'environnement de préparation, car le dossier `node_modules` reçu ne contenait pas le binaire Rollup adapté à Linux. Le ZIP exclut `node_modules` : `npm install` réinstallera les dépendances adaptées à l'ordinateur qui lance le projet.
