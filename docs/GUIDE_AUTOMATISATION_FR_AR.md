# Mafia Experience — Full Automation & Français / العربية

## 1. Objectif

Le projet fonctionne en **Full Automation** : l'administrateur prépare le scénario une fois, programme la date et les durées, puis Supabase exécute les étapes prévues sans que le navigateur ou le Dashboard Admin reste ouvert.

الهدف هو أن يقوم المشرف بإعداد السيناريو مرة واحدة، ثم ينفذ Supabase مراحل اللعبة تلقائياً حسب الجدول، دون الحاجة إلى إبقاء المتصفح أو لوحة التحكم مفتوحة.

## 2. Ce qui s'exécute automatiquement

1. Démarrage de l'événement à la date programmée.
2. Attribution équilibrée des rôles encore manquants aux participants inscrits.
3. Affectation des missions correspondant au rôle de chaque participant.
4. Publication progressive des indices non encore publiés, selon l'intervalle choisi.
5. Ouverture du vote à la fin de la phase d'enquête.
6. Fermeture du vote après la durée choisie.
7. Publication des résultats et révélation finale des personnages.
8. Clôture de l'événement après la période prévue après les résultats.

يتم تلقائياً: بدء الحدث، توزيع الأدوار الناقصة، إسناد المهام، نشر الأدلة تدريجياً، فتح التصويت وإغلاقه، نشر النتائج والكشف النهائي، ثم إنهاء الحدث.

Le rôle est attribué lors de la validation du QR Code. Au démarrage, le moteur complète uniquement les participants inscrits qui n'ont pas encore de rôle ; les rôles déjà attribués ne sont jamais remplacés.

يتم تعيين الدور عند تفعيل رمز QR. وعند بدء الحدث، يضيف النظام الأدوار للمشاركين المسجلين الذين لا يملكون دوراً فقط، ولا يغير الأدوار التي تم تعيينها مسبقاً.

## 3. Rôle de l'administrateur

### Avant de programmer

- Vérifier les quatre rôles officiels : Mafia, Citoyen, Docteur et Enquêteur. Les anciens rôles peuvent rester en base pour l'historique.
- Préparer les missions et choisir le rôle auquel chaque mission s'adresse.
- Préparer les indices et leurs contenus.
- Renseigner les champs français et arabes pour chaque personnage, mission et indice. Les deux langues sont exigées avant programmation.
- Générer et partager les QR Codes individuels aux participants.
- Choisir la date/heure de début et les durées du scénario.
- Cliquer une seule fois sur **Programmer toute l'expérience** après avoir vérifié le contenu.

### Après programmation

Le formulaire des rôles, missions et indices est verrouillé afin d'éviter de modifier le scénario pendant l'événement. L'administrateur conserve uniquement la fonction **Pause d'urgence / Reprendre**. La pause suspend les étapes restantes ; à la reprise, les étapes en attente sont décalées de la durée de la pause.

بعد الجدولة، يتم قفل إعدادات الشخصيات والمهام والأدلة لحماية السيناريو. يبقى للمشرف زر الإيقاف المؤقت للطوارئ والاستئناف. عند الاستئناف، يتم تأجيل الخطوات المتبقية بمدة التوقف.

**Important :** programmer un événement signifie qu'il démarrera et se clôturera automatiquement. Ne programmez l'événement réel qu'une fois les invitations, rôles, missions, indices, date et durées prêts.

## 4. Langues — Français / العربية

- Le bouton de langue en haut de l'écran bascule entre Français et العربية.
- En mode arabe, l'interface passe en RTL (lecture de droite à gauche).
- Les cinq rôles de l'application disposent de noms et descriptions arabes préremplis.
- Dans l'Admin Dashboard, les champs français et arabes des nouveaux rôles, missions et indices sont obligatoires. La programmation est bloquée si une traduction arabe manque dans un contenu actif.
- Les notifications automatiques disposent d'un titre et d'un texte en français et en arabe.
- Les contenus historiques déjà présents dans la base sont vérifiés au moment de la programmation ; complète leur version arabe si nécessaire.
- La préférence de langue est conservée dans le navigateur utilisé.

يدعم النظام الفرنسية والعربية. عند اختيار العربية تتحول الواجهة إلى اتجاه RTL. كما يمكن للمشرف إدخال أسماء الشخصيات والمهام والأدلة باللغتين. إذا لم تتم إضافة ترجمة عربية لمحتوى معين، يظهر النص الفرنسي كبديل.

## 5. Précision du calendrier

Supabase Cron vérifie le calendrier **une fois par minute**. Les étapes sont donc exécutées à la minute prévue ou au prochain passage du job, avec une précision d'environ une minute. Le traitement est côté base de données et ne dépend pas du navigateur.

يتحقق Supabase Cron من الجدول مرة كل دقيقة؛ لذلك قد يتم تنفيذ الخطوة في الدقيقة المحددة أو عند مرور المهمة التالية، بدقة تقارب دقيقة واحدة. التنفيذ يتم على الخادم ولا يعتمد على بقاء المتصفح مفتوحاً.

## 6. Mise à jour du projet Supabase existant

Le projet utilisé dans les tests possède déjà :

- la migration initiale `202612060001_initial_schema.sql` ;
- la migration QR `202612070001_qr_invitation_auto_roles.sql` ;
- les deux Edge Functions QR déjà déployées.

Pour ce projet existant, **n'exécutez pas à nouveau les deux anciennes migrations**. Il faut appliquer uniquement :

`supabase/migrations/202612070002_full_automation_bilingual.sql`

### Étapes SQL

1. Ouvrir Supabase Dashboard → SQL Editor → New query.
2. Ouvrir le fichier ci-dessus dans VS Code.
3. Copier tout le contenu et le coller dans SQL Editor.
4. Cliquer sur Run.
5. Vérifier le message de succès.

Cette migration ajoute les champs arabes, les tables de calendrier, les fonctions sécurisées, les notifications bilingues et le job Cron. Elle vérifie aussi que les rôles, missions actives et indices ont bien leurs textes français et arabes avant d'accepter la programmation.

### Redéployer les Edge Functions mises à jour

Depuis le terminal VS Code, à la racine du projet :

```powershell
npx supabase functions deploy create-invitation --project-ref YOUR_NEW_PROJECT_REF --yes
npx supabase functions deploy redeem-invitation --project-ref YOUR_NEW_PROJECT_REF --yes
```

Les fichiers `.env.local` ne sont pas inclus dans l'archive. Conservez votre fichier local actuel et copiez-le dans le nouveau dossier du projet.

## 7. Utilisation de la programmation automatique

1. Ouvrir `http://localhost:5173/admin` ou le domaine Vercel.
2. Vérifier et préparer les cinq rôles, les missions et les indices en français/arabe.
3. Générer les invitations QR et les partager aux participants.
4. Dans le panneau **Automatisation**, choisir la date/heure du démarrage, la durée de l'enquête, l'intervalle entre les indices, la durée du vote et la période après résultats.
5. Vérifier le nombre d'indices non publiés : ils seront répartis automatiquement entre le démarrage et l'ouverture du vote.
6. Vérifier que chaque personnage, mission active et indice possède ses textes français et arabes.
7. Cliquer sur **Programmer toute l'expérience** une seule fois.
8. Suivre les étapes et leur statut dans le Dashboard. Le navigateur peut ensuite être fermé.
9. En cas de problème réel, utiliser **Pause d'urgence** ; reprendre ensuite lorsque le problème est résolu.

## 8. Vérifications dans Supabase

Vérifier que le job Cron existe :

```sql
select jobname, schedule, active
from cron.job
where jobname = 'mafia-event-automation-every-minute';
```

Vérifier le plan d'un événement :

```sql
select event_id, automation_enabled, automation_paused, timezone, last_tick_at
from public.event_automation_settings
order by updated_at desc;
```

Vérifier les étapes programmées :

```sql
select action_type, execute_at, status, attempts, last_error, processed_at
from public.event_automation_steps
where event_id = 'VOTRE_EVENT_ID'::uuid
order by execute_at;
```

## 9. Limites à connaître avant un événement réel

- **E-mails d'invitation :** les QR Codes sont générés, mais leur envoi par e-mail n'est pas automatisé. L'administrateur doit partager le QR ou le lien.
- **Photobooth Tcheezebox :** l'application permet actuellement aux participants d'ajouter des photos dans leurs souvenirs. La connexion directe à une borne Tcheezebox, la récupération automatique des photos, les filtres et les cadres nécessitent l'API/SDK ou la procédure d'export officielle du fournisseur.
- **Game engine :** le scénario est automatisé selon un calendrier déterministe préparé par l'administrateur. Il ne s'agit pas d'un maître du jeu IA qui invente des événements en temps réel.
- **Précision :** le job Cron tourne à la minute, pas à la seconde. Supabase indique que Cron s'appuie sur `pg_cron`, conserve les tâches dans `cron.job` et expose leur historique dans `cron.job_run_details`.
- **Production :** tester le parcours complet sur un événement de test avant de programmer l'événement réel. La dernière étape clôture automatiquement l'événement.

