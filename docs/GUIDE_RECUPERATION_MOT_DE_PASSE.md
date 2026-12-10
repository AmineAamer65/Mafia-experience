Mafia Experience — récupération du mot de passe

Ajouts dans cette version :
- Lien « Mot de passe oublié ? » sur la page de connexion.
- Formulaire d'envoi du lien de récupération par e-mail via Supabase Auth.
- Page /reset-password pour choisir et confirmer un nouveau mot de passe.
- Traductions FR / AR pour les nouveaux écrans.
- Le lien de récupération revient sur le domaine configuré dans VITE_APP_URL ou, à défaut, sur le domaine courant du site. Il ne doit jamais pointer vers localhost en production.

Configuration Supabase obligatoire avant le test :
1. Ouvrir Supabase > Authentication > URL Configuration.
2. Définir le Site URL sur le domaine Vercel actuellement utilisé (par exemple, https://TON-DOMAINE-VERCEL).
3. Ajouter cette URL dans Redirect URLs :
   https://TON-DOMAINE-VERCEL/reset-password
4. Vérifier aussi que l'URL de connexion /login est autorisée si votre configuration l'exige.
5. Déployer cette version sur Vercel.
6. Tester « Mot de passe oublié ? » avec une adresse e-mail de test, puis ouvrir le lien reçu sur le téléphone.

Important :
- Le changement de code ne modifie aucun compte ni mot de passe existant.
- Les e-mails sont envoyés par le fournisseur configuré dans Supabase Auth (SMTP).
- Si l'e-mail de récupération n'arrive pas, vérifier Authentication > Logs et la configuration SMTP.
- La construction locale n'a pas pu être validée dans cet environnement faute de fin d'installation des dépendances ; lancer `npm install` puis `npm run build` dans le dossier Mafia avant déploiement.
