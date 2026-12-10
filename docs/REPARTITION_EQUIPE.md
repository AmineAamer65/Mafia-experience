# Répartition technique de l'équipe — Mafia Experience

Cette répartition reprend les six responsabilités annoncées par l'équipe et les relie à la base technique livrée.

## 1. AMINE — Chef de projet, Architecture & Intégration

**Périmètre :** architecture globale, intégration et livraison.

- Initialiser et maintenir le projet React + Vite et le dépôt Git.
- Définir les conventions de nommage, la structure des dossiers et les composants partagés.
- Configurer React Router, les routes privées et la navigation selon le type de compte.
- Coordonner l'intégration Supabase côté React avec Heba.
- Intégrer les modules Khadija, Maryem, Houda et Taha.
- Assurer les revues de code, les tests d'intégration et la recette finale.
- Configurer Vercel et les variables d'environnement sans exposer les clés privées.
- Piloter l'intégration Tcheezebox en obtenant la documentation/API et les accès nécessaires.

**Livrables :** architecture React, configuration de navigation, intégration générale, dépôt Git propre et déploiement Vercel.

## 2. KHADIJA — Frontend, Landing Page & Inscription

**Périmètre :** entrée publique dans l'expérience.

- Développer la Landing Page et les pages Présentation/About et Contact.
- Concevoir les formulaires Register et Login.
- Créer l'interface d'invitation et l'accès par lien/QR Code.
- Vérifier le parcours d'un participant qui reçoit, ouvre et active son invitation.
- Assurer le responsive design et l'accessibilité des formulaires.

**Livrables :** site public, formulaires d'authentification, page d'invitation et QR Code.

## 3. MARYEM — Game System, Rôles & Missions

**Périmètre :** règles métier et logique du jeu.

- Définir les descriptions et règles des quatre personnages officiels : Mafia, Citoyen, Docteur et Enquêteur.
- Concevoir les règles d'attribution aléatoire et leur équilibre selon le nombre de participants.
- Créer et organiser les missions générales et les missions réservées à certains rôles.
- Définir les transitions de statut : En attente, En cours, Terminée.
- Tester les missions, la compréhension des consignes et l'équilibre du scénario.
- Coordonner avec Heba la traduction des règles métier en contraintes/fonctions Backend.

**Livrables :** catalogue des personnages, règles d'attribution, catalogue des missions et scénarios de test.

## 4. HOUDA — Frontend, Admin Dashboard & Gestion de l'événement

**Périmètre :** outils de l'organisateur.

- Développer les vues administrateur : participants, indices, rôles/missions, votes et résultats.
- Permettre la création, la publication, la modification et la suppression des indices.
- Gérer le démarrage et la clôture de l'événement.
- Piloter l'ouverture des votes et la publication des résultats.
- Suivre les indicateurs : participation, accomplissement des missions, votes et satisfaction.
- Afficher les invitations QR et les messages de contact.
- Tester chaque action avec un compte administrateur et vérifier qu'un participant n'y a pas accès.

**Livrables :** Admin Dashboard connecté aux opérations Backend et aux données de l'événement.

## 5. HEBA — Backend, Database & API

**Périmètre :** structure des données, règles métier côté serveur et sécurité.

- Créer et maintenir le projet Supabase/PostgreSQL.
- Gérer les tables et relations : profiles, events, event_participants, roles, participant_roles, missions, participant_missions, clues, votes, event_settings, invitations, memories, notifications, event_feedback et contact_messages.
- Configurer Supabase Auth et le profil par défaut `participant`.
- Maintenir les règles RLS et les fonctions RPC sensibles.
- Gérer l'attribution des rôles, le vote unique et la publication des résultats côté serveur.
- Configurer Supabase Realtime et le stockage privé des photos.
- Déployer et sécuriser les Edge Functions d'invitation.
- Tester les accès avec un compte Admin et au moins deux comptes Participant.

**Livrables :** migration SQL, base relationnelle, politiques RLS, fonctions RPC, Edge Functions, Storage et Realtime.

## 6. TAHA — Frontend, Participant Dashboard & UX

**Périmètre :** parcours du participant.

- Développer l'espace personnel et l'affichage du personnage secret.
- Développer les pages Missions et Indices.
- Intégrer l'interface de vote et les résultats publiés.
- Afficher les notifications reçues en direct.
- Développer l'espace de souvenirs numériques avec consentement.
- Ajouter l'évaluation post-événement et améliorer le parcours Before / During / After.
- Préparer les tests UX mobile et vérifier que les informations secrètes restent privées.
- Coordonner l'affichage des photos avec Amine et le stockage avec Heba.

**Livrables :** Participant Dashboard, missions, indices, votes, notifications, résultats, souvenirs et feedback.

## Matrice des dépendances

| Fonction | Responsable interface / métier | Responsable Backend / intégration |
|---|---|---|
| Landing, About, Contact | Khadija | Heba (messages Contact) |
| Login / Register | Khadija | Heba (Supabase Auth), Amine (routes protégées) |
| Invitations / QR | Khadija | Heba (Edge Functions), Amine (intégration) |
| Rôles et missions | Maryem | Heba (schéma et RPC) |
| Admin Dashboard | Houda | Heba (RLS/RPC), Amine (intégration) |
| Votes et résultats | Taha (interface), Houda (contrôle) | Heba (fonction sécurisée) |
| Notifications | Taha / Houda | Heba (triggers et Realtime) |
| Souvenirs numériques | Taha | Heba (Storage/RLS), Amine (Photobooth) |
| Tcheezebox Photobooth | Taha / Amine | Heba (stockage et liaison aux comptes) |
| Déploiement final | Amine | Heba (configuration Backend) |

## Règle de travail commune

Chaque module doit être livré avec : composant/interface, connexion aux données réelles ou données de test clairement identifiées, état de chargement, état vide, gestion d'erreur et preuve de test. Les clés privées, la logique d'attribution des rôles, les votes et les règles d'accès ne doivent jamais être confiés uniquement au Frontend.
