# V17 — Plan des espaces, navigation et parcours d'écran

Date : 23 décembre 2026  
Statut : blueprint fonctionnel — les écrans ne sont pas encore implémentés.

## 1. Principes d'expérience

- Mobile-first, utilisable sur Android avec réseau faible.
- Une navigation courte, structurée par tâches plutôt que par tables SQL.
- Les actions principales visibles selon le mandat et le périmètre de l'utilisateur.
- Aucun menu ne révèle l'existence d'un dossier confidentiel à une personne non autorisée.
- Les listes affichent le strict nécessaire ; les détails sont chargés à la demande.
- Une fiche indique clairement la source et le niveau de vérification de chaque donnée.
- Les actions irréversibles sont remplacées par archivage ou correction traçable.

## 2. Navigation de référence

### Accueil
- synthèse des tâches en attente ;
- activités à venir ;
- indicateurs autorisés ;
- alertes de qualité de données, sans exposer de détails confidentiels.

### Communautés
- huit communautés ;
- fiche de communauté ;
- responsables et mandats actifs ;
- activité récente ;
- indicateurs et offrandes selon habilitation.

### Fidèles
- répertoire filtré par périmètre ;
- recherche par nom et critères non sensibles ;
- création d'une fiche ;
- fiche individuelle avec onglets :
  - identité et coordonnées autorisées ;
  - rattachement et historique ;
  - responsabilités et participation ;
  - étapes administratives/sacramentelles, accès séparé ;
  - famille, uniquement selon les autorisations.

### Familles
- recherche de foyer ;
- composition et liens déclarés ;
- validation/correction des liens ;
- avertissement si des membres relèvent de communautés différentes ;
- aucun bouton « ouvrir tous les dossiers » sans contrôle individuel.

### Activités et services divins
- calendrier des activités ;
- rapports V16 ;
- circuit de transmission, contrôle et validation conservé ;
- accès aux archives et exports selon permissions.

### Offrandes
- période de déclaration ;
- saisie par communauté et catégorie ;
- contrôle et validation ;
- synthèses CDF et USD affichées séparément ;
- historique des corrections et exports autorisés.

### Commissions
- liste des commissions ;
- membres et mandats ;
- programme et réunions ;
- rédaction et transmission des comptes rendus au RD, SRD et C.O ;
- suivi de réception.

### Secrétariat et administration
- courriers, décisions, procès-verbaux et archives ;
- registre des nominations ;
- comptes et permissions ;
- journal d'activité autorisé.

### Solidarité, patrimoine et suivi pastoral
- espaces séparés, activés uniquement après définition des habilitations ;
- pas de raccourci vers ces dossiers depuis les fiches ordinaires ;
- aucune notification contenant des détails personnels.

## 3. Parcours essentiels

### Créer un dossier individuel
1. Choisir la communauté de rattachement autorisée.
2. Saisir les données minimales.
3. Vérifier les homonymes possibles.
4. Enregistrer comme « à confirmer » si les pièces ou informations manquent.
5. Journaliser l'auteur et la date.

### Rattacher une personne à une famille
1. Rechercher les personnes existantes.
2. Créer ou sélectionner un foyer.
3. Déclarer le type de relation et son niveau de vérification.
4. Signaler les communautés différentes.
5. Enregistrer sans ouvrir automatiquement les dossiers liés.

### Corriger une donnée
1. Afficher la valeur existante et son statut.
2. Saisir la correction et son motif.
3. Conserver l'historique.
4. Soumettre à validation si la donnée est sensible ou déjà vérifiée.

### Déclarer une offrande
1. Sélectionner une période ouverte.
2. Sélectionner la catégorie.
3. Saisir le montant et la devise.
4. Enregistrer en brouillon ou transmettre.
5. Contrôle et validation par les personnes habilitées.
6. Conserver les corrections et motifs.

### Transmettre un rapport de commission
1. Le responsable de commission prépare le compte rendu.
2. Il le transmet au RD, au SRD et au C.O.
3. Le système enregistre les destinataires et accusés de réception.
4. Le RC n'est pas destinataire par défaut.

## 4. États d'interface obligatoires

- chargement initial et chargement partiel ;
- aucun résultat ;
- aucun droit d'accès ;
- données à confirmer ;
- conflit de modification ;
- brouillon non transmis ;
- transmission en attente ;
- validation refusée avec motif ;
- connexion interrompue / reprise ;
- session expirée ;
- export en préparation / terminé / refusé.

## 5. Accessibilité et qualité mobile

- cibles tactiles confortables ;
- libellés persistants, pas uniquement des placeholders ;
- navigation clavier et focus visible ;
- contraste WCAG AA visé ;
- tableaux transformés en cartes lisibles sur petits écrans ;
- formulaires fractionnés en étapes courtes ;
- confirmation avant archivage, fusion ou validation ;
- date, devise et statut explicitement affichés.

## 6. Mesure de réussite

- un RC retrouve une fiche de sa communauté sans voir les autres ;
- une saisie simple peut être terminée sur téléphone ;
- les données non vérifiées sont visuellement distinguées ;
- une relation familiale ne révèle pas d'information privée non autorisée ;
- les offrandes sont lisibles sans mélange de devises ;
- le parcours V16 reste inchangé pour les rapports de services divins ;
- l'utilisateur comprend toujours si une action est enregistrée, transmise ou validée.

Ce plan décrit la cible fonctionnelle ; il ne constitue pas une maquette interactive ni une preuve d'implémentation.
