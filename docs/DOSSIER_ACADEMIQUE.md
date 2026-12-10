# MAFIA EXPERIENCE — Dossier de conception et de réalisation

**Projet :** Mafia Experience — Powered by Tcheezebox Live 2030  
**Concept :** expérience événementielle universitaire phygitale, interactive et participative  
**Signature :** Trust no one. Experience everything.

> **Note méthodologique importante :** ce dossier distingue les éléments du concept, les propositions de conception et les résultats qui devront provenir du terrain. Les entretiens et tests utilisateurs ne sont pas simulés. Les sections signalées « à compléter après enquête » doivent être renseignées avec de vraies réponses et observations.

---

## 1. Présentation du concept

Mafia Experience transforme un événement en enquête collective. Chaque participant devient un personnage d'une histoire fictive et reçoit une identité secrète, un ensemble de missions et des informations qui peuvent influencer l'évolution du scénario. Les rôles retenus pour la version finale sont : Mafia, Citoyen, Docteur et Enquêteur. Chaque groupe de jeu comprend un exemplaire de chacun de ces quatre rôles.

Les participants découvrent les indices, réalisent des missions, échangent des informations, créent des alliances et votent. Les décisions collectives influencent le déroulement de l'expérience ; le scénario n'est donc pas nécessairement entièrement prédéterminé.

Le Photobooth Tcheezebox est intégré à l'histoire. Il permet de réaliser des photos personnalisées selon les rôles et peut contribuer à la création de souvenirs numériques ou, sous réserve des règles du scénario, d'éléments visuels de l'enquête.

## 2. Problématique et proposition de valeur

**Problématique de conception :** comment transformer un photobooth événementiel classique en une expérience phygitale continue, dans laquelle les participants ne sont pas seulement spectateurs mais deviennent acteurs d'une histoire collective ?

**Proposition de valeur :** associer une enquête interactive, un espace numérique personnel et une expérience Photobooth pour créer un parcours avant, pendant et après l'événement.

- Valeur émotionnelle : suspense, surprise, plaisir et immersion.
- Valeur sociale : rencontres, communication, coopération et compétition amicale.
- Valeur fonctionnelle : accès digital, missions, progression et souvenirs.
- Valeur symbolique : identité secrète, rôle unique et contribution à une histoire commune.

## 3. Parcours phygital — Before / During / After

### Before the Event — Secret Identity

Le participant reçoit une invitation digitale ou un QR Code. Après activation de l'invitation, il accède à son espace personnel, découvre son identité secrète et prend connaissance des missions disponibles. L'objectif de cette phase est de susciter la curiosité et l'anticipation.

### During the Event — The Investigation

Le participant réalise ses missions, découvre les indices et interagit avec les autres joueurs. L'organisateur peut publier de nouveaux éléments et ouvrir le vote à un moment défini. L'application accompagne le déroulement de l'événement sans remplacer l'interaction en présentiel.

### Evidence Photo — Tcheezebox Photobooth

Le Photobooth devient un point de contact de l'expérience. Le participant peut être photographié avec un cadre lié à son personnage. Certaines photos peuvent être utilisées dans le scénario uniquement selon les règles de l'organisateur et les autorisations des personnes concernées.

### Final Reveal

Les votes sont clôturés et l'organisateur publie les résultats. Les identités sont révélées selon le scénario de l'édition.

### After the Event — Digital Memories

Le participant retrouve dans son espace ses photos autorisées, son personnage, un résumé de l'enquête et le résultat final. Le téléchargement et le partage restent soumis à ses choix et aux autorisations prévues.

## 4. Choix technologiques et justification

Le choix proposé retient trois briques principales, en cohérence avec le concept et la réalisation du MVP.

| Technologie | Rôle dans le projet | Justification |
|---|---|---|
| React + JavaScript | Application Web et interfaces Admin/Participant | Permet de construire une interface modulaire et réactive, adaptée aux parcours distincts de l'organisateur et des participants. |
| Supabase (PostgreSQL, Auth, RLS, Realtime, Storage) | Données, authentification, sécurité, synchronisation et stockage privé | Regroupe les fonctions nécessaires à une application événementielle connectée : base relationnelle, comptes utilisateurs, règles d'accès et mises à jour en temps réel. |
| QR Code | Accès à l'invitation et à l'espace personnel | Réduit les étapes d'accès le jour de l'événement et relie le point de contact physique à l'espace numérique. Le QR Code transporte un lien d'invitation individuel et limité dans le temps. |

**Tcheezebox Photobooth** est un équipement/point de contact de l'expérience et non une quatrième brique logicielle choisie. Son intégration technique réelle dépend de la documentation et des accès fournis par le prestataire.

## 5. Blue Sunflower Marketing : recherche documentaire et application au concept

Le *Blue Sunflower Marketing* est présenté dans les travaux de Wided Batat sur l'expérience client digitale et l'innovation expérientielle. La démarche vise à sortir d'une approche centrée uniquement sur les outils digitaux ou le produit, pour concevoir une expérience phygitale différenciante, mémorable et porteuse de dimensions émotionnelles.

Une synthèse publiée par Chester Consulting décrit quatre approches de disruption expérientielle : subjective, empirique, critique et expérientielle. Le titre de l'ouvrage de Wided Batat consacré à l'expérience client digitale mentionne également le Blue Sunflower Marketing et le rapprochement des expériences physiques et digitales. Une interview de l'autrice publiée par Xerfi Canal en juillet 2018 présente le concept sous l'angle « provoquer, intriguer, émouvoir ».

### Traduction en choix de conception

| Approche | Question de conception | Application possible à Mafia Experience |
|---|---|---|
| Subjective | Que ressent et imagine le participant ? | Créer une identité secrète, un sentiment de curiosité et une anticipation avant l'événement. |
| Empirique | Que fait concrètement le participant ? | Le faire scanner une invitation, accomplir des missions, chercher des indices, voter et utiliser le Photobooth. |
| Critique | Quelles habitudes peut-on remettre en question ? | Dépasser le rôle passif de visiteur d'un photobooth et éviter une animation sans continuité après la photo. |
| Expérientielle | Comment relier les interactions en une expérience globale ? | Relier le QR Code, les interactions physiques, l'application, le Photobooth et les souvenirs après l'événement. |

**Application proposée :** le Photobooth ne doit pas être traité comme une animation isolée. Il devient un moment narratif de l'enquête, tandis que le QR Code et l'espace personnel assurent la continuité entre les interactions physiques et numériques.

## 6. Opportunités de réenchantement — hypothèses à valider

Ces opportunités sont des propositions initiales. Elles ne doivent pas être présentées comme des attentes confirmées avant les entretiens et les tests.

1. **Identité secrète personnalisée :** transformer la simple invitation en entrée dans une histoire, avec un rôle et une mission personnalisés.
2. **Photobooth comme preuve narrative :** faire de la photo un souvenir lié au personnage ou, lorsque le scénario et le consentement le permettent, un élément de l'enquête.
3. **Continuité après l'événement :** prolonger l'expérience grâce à une galerie privée, un résumé de l'enquête et les résultats finaux.

## 7. Storyboard — 5 scènes proposées

| Scène | Point de contact | Action du participant | Émotion recherchée | Réponse du système |
|---|---|---|---|---|
| 1. Invitation | Smartphone / QR Code | Le participant ouvre son invitation et active son accès. | Curiosité | Le système vérifie le lien et associe le compte à l'événement. |
| 2. Identité | Espace personnel | Le participant découvre son personnage et ses missions secrètes. | Surprise / anticipation | L'application affiche uniquement les informations qui lui sont destinées. |
| 3. Enquête | Espace événementiel + application | Le participant échange, recherche des indices et met à jour ses missions. | Suspense / coopération | Les indices publiés et la progression sont synchronisés. |
| 4. Evidence Photo & vote | Photobooth + smartphone | Le participant prend une photo personnalisée puis vote lorsque le vote est ouvert. | Fierté / tension | La photo est associée à son espace avec consentement ; le vote est enregistré une seule fois. |
| 5. Final Reveal & Memories | Application / galerie numérique | Le participant découvre les résultats et consulte ses souvenirs. | Satisfaction / nostalgie | Les résultats sont publiés et les souvenirs autorisés sont accessibles. |

## 8. Recherche terrain — guide de 5 entretiens authentiques

### Objectif

Comprendre les habitudes, attentes, freins et réactions de consommateurs potentiels face aux animations événementielles, aux jeux participatifs et aux souvenirs Photobooth.

### Profils à recruter

Recruter au moins cinq personnes correspondant à des consommateurs potentiels de l'expérience. Noter uniquement les informations utiles à l'étude et demander le consentement avant tout enregistrement.

### Questions ouvertes proposées

1. Raconte-moi la dernière animation ou expérience événementielle à laquelle tu as participé. Qu'est-ce qui t'a marqué ?
2. Qu'est-ce qui te donne envie de participer activement à une animation plutôt que de simplement regarder ?
3. Comment réagis-tu aux jeux avec des rôles secrets, des missions ou des énigmes ? Pourquoi ?
4. Qu'est-ce qui pourrait te gêner dans ce type d'expérience (temps, complexité, confidentialité, pression sociale, usage du téléphone) ?
5. Quelle place accordes-tu aux photos et aux souvenirs après un événement ?
6. Que penserais-tu d'un Photobooth dont les photos seraient liées à ton personnage ou à une histoire ?
7. Qu'est-ce qui te donnerait envie de revenir ou de recommander cette expérience ?
8. Quelle amélioration rendrait cette expérience plus simple, amusante ou mémorable ?

### Fiche de synthèse — à remplir après chaque entretien

- Code participant : P01 / P02 / P03 / P04 / P05
- Date et mode de l'entretien :
- Profil utile à l'étude (sans données sensibles) :
- Citation exacte pertinente :
- Besoin exprimé :
- Frein ou frustration :
- Attente envers le Photobooth :
- Attente envers l'application :
- Idée inattendue :
- Insight provisoire :

**Ne pas compléter ces champs à partir d'une supposition.**

## 9. Persona — canevas à produire après les entretiens

**Nom fictif :** à définir à partir du segment observé (ne pas utiliser le nom d'un répondant).  
**Contexte :** à établir à partir des éléments récurrents des entretiens.  
**Objectifs :** à documenter.  
**Motivations :** à documenter.  
**Freins :** à documenter.  
**Comportements numériques :** à documenter.  
**Attentes vis-à-vis du Photobooth :** à documenter.  
**Citation représentative :** uniquement une citation réelle, anonymisée et reproduite fidèlement.

## 10. Test du concept auprès d'au moins 3 consommateurs

### Protocole

- Recruter trois personnes n'ayant pas participé à la conception.
- Présenter le concept avec le storyboard, sans expliquer les réponses attendues.
- Demander à la personne de réaliser les tâches ci-dessous sur un prototype.
- Observer les hésitations, erreurs, questions et commentaires sans guider immédiatement.
- Demander un retour à chaud et noter les améliorations proposées.

### Tâches de test

1. Ouvrir une invitation QR et expliquer ce qui se passe ensuite.
2. Retrouver son identité secrète et identifier une mission.
3. Trouver un indice et expliquer comment il peut aider l'enquête.
4. Repérer quand le vote est disponible et comprendre comment voter.
5. Retrouver une photo souvenir et expliquer les choix de confidentialité.

### Mesures

- Tâche réussie / partiellement réussie / non réussie.
- Temps observé (sans objectif inventé).
- Nombre d'erreurs ou d'hésitations.
- Compréhension du rôle et des missions.
- Compréhension de la confidentialité des rôles et des photos.
- Satisfaction déclarée et commentaire libre.

### Tableau des résultats — à compléter après les tests

| Testeur | Tâches réussies | Difficultés observées | Citation/commentaire | Amélioration prioritaire |
|---|---|---|---|---|
| T01 | À mesurer | À observer | À recueillir | À déterminer |
| T02 | À mesurer | À observer | À recueillir | À déterminer |
| T03 | À mesurer | À observer | À recueillir | À déterminer |

## 11. KPIs et évaluation

- **Participation Rate** = participants actifs / personnes invitées ou éligibles × 100.
- **Mission Completion Rate** = missions terminées / missions attribuées × 100.
- **Satisfaction Score** = moyenne des notes données après l'événement.

Les objectifs chiffrés doivent être définis après les premiers tests et ne doivent pas être présentés comme des résultats tant que les données réelles ne sont pas collectées.

## 12. Éthique, sécurité et limites

- La participation doit rester volontaire.
- Un participant doit pouvoir refuser un rôle, une photo ou le partage de ses données.
- Les photos ne doivent pas être rendues publiques automatiquement. Le consentement au stockage doit être distinct du consentement au partage, et les personnes identifiables présentes sur une photo doivent également être prises en compte.
- Les rôles secrets doivent être protégés par des règles d'accès côté serveur.
- Les votes doivent être limités et protégés contre les doubles soumissions.
- Une durée de conservation des données et une procédure de suppression doivent être déterminées.
- Une modération des photos et contenus doit être prévue.
- Une alternative doit être prête en cas de panne réseau ou Photobooth : fiches de missions imprimées, indices papier et feuille de vote de secours, avec saisie ultérieure par l'organisateur.

## 13. Conclusion

Mafia Experience propose une transformation du Photobooth en expérience phygitale participative. Son intérêt repose sur la continuité du parcours, l'implication des participants et la place narrative donnée à la photo. La réalisation technique permet de structurer les interactions et les accès, mais la pertinence du concept doit encore être confirmée par les entretiens et les tests utilisateurs.

---

## Références documentaires

- Batat, W. (2018). *Concevoir et améliorer l'expérience client digitale : Le Triangle de l'Expérience Digitale, le Blue Sunflower Marketing et l'approche Phygical 2030*. Eyrolles. https://www.editions-eyrolles.com/livre/concevoir-et-ameliorer-l-experience-client-digitale
- Xerfi Canal (19 juillet 2018). *Le blue sunflower marketing : provoquer, intriguer, émouvoir* — entretien avec Wided Batat. https://www.xerficanal.com/strategie-management/emission/Le-blue-sunflower-marketing-_-provoquer%2C-intriguer%2C-emouvoir_3745959.html
- Chester Consulting. *100 Digital Factories* — synthèse des tendances de l'expérience client digitale, dont le Blue Sunflower Marketing. https://chesterconsulting.ma/wp-content/uploads/dae-uploads/100-digital-factories.pdf
- Document de cadrage du projet : *Mafia Experience — Powered by Tcheezebox Live 2030* (document fourni par l'équipe).


## 14. Trame pour l'oral — 10 minutes

| Temps | Partie | Contenu à présenter |
|---|---|---|
| 0:00–1:00 | Introduction | Présenter Tcheezebox, le concept et la signature Mafia Experience. |
| 1:00–2:00 | Problématique | Expliquer la limite d'une animation Photobooth isolée et l'objectif d'une expérience continue. |
| 2:00–3:00 | Concept | Décrire les rôles, les missions, les indices et les décisions collectives. |
| 3:00–4:15 | Parcours phygital | Présenter Before / During / After et les points de contact. |
| 4:15–5:15 | Photobooth | Expliquer la place des photos personnalisées dans le récit et les souvenirs. |
| 5:15–6:15 | Blue Sunflower | Présenter les quatre approches et la manière dont elles inspirent le concept. |
| 6:15–7:30 | Prototype technique | Montrer React, Supabase, QR Code, les espaces Admin/Participant et la sécurité. |
| 7:30–8:30 | Validation | Présenter les entretiens et tests réels une fois effectués ; expliquer les limites actuelles. |
| 8:30–9:30 | Valeur & KPIs | Présenter participation, missions terminées et satisfaction. |
| 9:30–10:00 | Conclusion | Résumer la différenciation et ouvrir sur la prochaine édition. |

**Consigne :** ne pas annoncer des entretiens, tests, scores ou retours qui n'ont pas réellement été collectés. Si la validation terrain n'est pas terminée le jour de l'oral, présenter clairement le protocole et le statut des travaux.
