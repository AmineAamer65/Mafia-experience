# Mafia Experience — Recovery System Update

## Fichiers modifiés

- `src/pages/AdminDashboard.jsx` — panneau de récupération, action par groupe, relance d'étape en échec, redémarrage global, QR PNG et partage WhatsApp.
- `src/lib/api.js` — appels RPC sécurisés vers Supabase pour les trois opérations de récupération.
- `src/context/LanguageContext.jsx` — libellés du nouveau panneau en arabe.
- `src/styles.css` — styles responsives du panneau de récupération.
- `supabase/migrations/202612110001_game_recovery_controls.sql` — fonctions SQL administrateur et journal d'audit.
- `docs/GUIDE_RECUPERATION_JEU.md` — procédure d'application et de test.
- `docs/PLAN_DE_TESTS.md` — nouveaux tests F20 à F24.

## Ordre de mise en production

1. Appliquer `supabase/migrations/202612110001_game_recovery_controls.sql` dans le SQL Editor du projet Supabase existant.
2. Vérifier le succès de la migration.
3. Remplacer les fichiers du dépôt GitHub par les fichiers du dossier mis à jour (contenu du dossier `Mafia/` à la racine du dépôt, sans créer `Mafia/Mafia/`).
4. Vérifier que Vercel lance un nouveau déploiement et que le statut est `Ready`.
5. Tester d'abord sur un événement de test.

## Sécurité et fichiers exclus

L'archive ne contient volontairement pas `.env.local`, `node_modules/` ni `dist/`. Conserver les variables Supabase dans les paramètres d'environnement de l'hébergeur et ne jamais téléverser `.env.local` dans GitHub.
