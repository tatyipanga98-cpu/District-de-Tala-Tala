# District de Tala-Tala — Cadrage V17

## 1. Objet et stratégie

La V17 étend l'application V16 du District de Tala-Tala vers un outil de gestion administrative et communautaire. Elle doit être construite par étapes, dans la branche `v17/fondations-dossiers`, sans modification directe de `main`, sans déploiement de production et sans migration Supabase exécutée automatiquement.

La V16 reste la référence fonctionnelle tant que les nouvelles fonctions ne sont pas vérifiées. La V17 doit préserver les rapports de service divin, leurs validations, les corrections liées, les exports, les statistiques et les règles de calcul existantes.

## 2. Périmètre fonctionnel retenu

### 2.1 Administration du district
- Référentiel des huit communautés et de leurs responsables.
- Registre des nominations, charges, mandats et périodes de fonction.
- Organisation du district, réunions, procès-verbaux, décisions, correspondances et archives.
- Les fonctions RD (Responsable de district), SRD (Suppléant du responsable de district) et C.O (Chargé d'organisation) sont représentées comme autorités du district. Aucune hiérarchie supplémentaire entre ces trois fonctions ne doit être inventée.
- Les responsables de commissions rendent compte directement au RD, au SRD et au C.O. Ils ne sont pas subordonnés aux RC dans le modèle de compte rendu.

### 2.2 Communautés
- Espace propre à chacune des huit communautés : responsables, activités, rapports, offrandes et indicateurs.
- Un RC ne consulte que les données autorisées de sa propre communauté.
- L'administration du district dispose d'une vue consolidée des huit communautés, sans accès automatique aux notes pastorales confidentielles.

### 2.3 Dossiers individuels des fidèles
- Fiche individuelle avec identité, coordonnées utiles, communauté de rattachement, date d'arrivée et informations administratives nécessaires.
- Historique documenté des étapes sacramentelles : saint-baptême d'eau, saint-scellé et sainte cène.
- Responsabilités, charges et participation aux activités, selon les droits accordés.
- Chaque donnée doit pouvoir être qualifiée : déclarée, vérifiée, documentée ou à confirmer.
- Une donnée inconnue reste inconnue : ne jamais déduire l'absence d'un sacrement, d'une relation familiale ou d'une responsabilité à partir d'un champ vide.

### 2.4 Dossiers familiaux
- Fiche de famille et liens explicites entre personnes : parent/enfant, conjoint et autres liens utiles.
- Historique des modifications et correction des liens erronés.
- Le rattachement d'un fidèle à une famille ne donne pas automatiquement accès à toutes les informations privées des autres membres.

### 2.5 Vie communautaire et accompagnement pastoral
- Suivi administratif des nouveaux arrivants, intégrations, transferts, visites et étapes documentées.
- Les notes pastorales confidentielles sont isolées des dossiers administratifs ordinaires.
- Accès strictement limité, journalisé et justifié par fonction. Éviter les commentaires subjectifs et la collecte de données personnelles non nécessaires.

### 2.6 Services divins et activités
- Conservation du workflow V16 : brouillon, transmis, en contrôle, contrôlé, validé et correction.
- Conservation des règles existantes : un officiant principal, cinq assistants au maximum, fiches validées verrouillées, correction liée et remplacement statistique selon les règles V16.
- Calendrier des réunions, conférences, cérémonies, visites et autres activités, sans confondre ces événements avec les rapports de service divin.

### 2.7 Offrandes — périmètre financier volontairement limité
Inclus :
- Déclarations d'offrandes par communauté, catégorie et période.
- Distinction stricte des devises CDF et USD ; aucune addition entre devises.
- Contrôle, validation, corrections tracées, synthèses et exports.

Exclus explicitement :
- Comptabilité générale, dépenses, salaires, budgets généraux, fournisseurs, gestion de caisse générale, dettes et rapprochements bancaires.

### 2.8 Commissions
- Répertoire des commissions, responsables, membres, mandats, programmes, réunions et comptes rendus.
- Circuit de rapport direct au RD, au SRD et au C.O.
- Les responsables de commissions ne voient que les données nécessaires à leur mission.

### 2.9 Solidarité et action sociale
- Registre restreint des bénéficiaires, aides accordées, dates, types d'assistance et suivi utile.
- Statistiques agrégées lorsque l'identité n'est pas nécessaire.
- Accès aux identités limité aux personnes explicitement habilitées.

### 2.10 Secrétariat et patrimoine
- Courriers entrants/sortants, notes, invitations, procès-verbaux, décisions et archives avec versionnage.
- Inventaire du matériel, des locaux et des équipements, affectations et entretien.
- L'application TALA-TALA CHORISTES 2026 reste un projet autonome : aucune fusion de bases ou de comptes n'est autorisée par défaut.

## 3. Rôles et contrôle d'accès

Le contrôle d'accès doit combiner rôle, communauté, domaine fonctionnel et sensibilité de la donnée. Le masquage d'un écran ne constitue jamais une protection suffisante : les règles doivent être imposées par Supabase RLS et, si nécessaire, par des fonctions serveur contrôlées.

Principes :
- Comptes nominatifs ; aucun compte partagé.
- RC : périmètre de sa communauté uniquement.
- RD, SRD et C.O : vue consolidée adaptée à leurs fonctions, sans privilège implicite sur les notes pastorales restreintes.
- Responsables de commissions : périmètre de leur commission et des rapports qui leur sont destinés.
- Saisie d'un rapport : aucun droit implicite de consultation des dossiers individuels.
- Exports, consultations sensibles, modifications, validations et changements de droits journalisés.
- Les droits sont refusés par défaut et accordés au strict nécessaire.

La matrice détaillée des permissions doit être validée avant la création des tables et politiques RLS.

## 4. Principes de données et de sécurité

- Ne pas modifier ni supprimer les tables V16 avant inventaire de leur schéma réel et sauvegarde vérifiée.
- Ne pas rejouer les migrations historiques déjà appliquées.
- Concevoir les ajouts V17 comme des migrations additives, versionnées et réversibles lorsque cela est possible.
- Séparer les dossiers administratifs, familiaux, pastoraux et sociaux selon leur sensibilité.
- Éviter de mettre en cache hors ligne les dossiers individuels, familiaux, pastoraux ou sociaux avant une analyse de menace, un plan de purge et une validation de sécurité.
- Prévoir correction, traçabilité, sauvegarde, restauration et politique de conservation.
- Ne jamais exposer une clé Supabase secrète dans le navigateur.
- Vérifier les règles de protection des données applicables en République démocratique du Congo avant mise en production.

## 5. Compatibilité V16 et règles à préserver

La V17 doit préserver, sauf décision explicite ultérieure :
- Les identifiants de rapports et leur immutabilité.
- Le workflow et les transitions de statuts.
- Les règles d'officiant et d'assistants.
- Le verrouillage des rapports validés.
- Le traitement des corrections liées.
- Les calculs statistiques partagés par les écrans, PDF et CSV.
- La séparation des montants CDF et USD.
- Les mécanismes d'idempotence, de synchronisation et de détection de conflits, après audit de leurs implications sur les nouvelles données.

## 6. Étapes de réalisation

### Étape 0 — Audit technique obligatoire
1. Cartographier les écrans, fonctions, tables, vues, RPC, Edge Functions, politiques RLS, triggers et index réellement utilisés par V16.
2. Obtenir un export du schéma Supabase de production et vérifier les migrations effectivement appliquées.
3. Identifier les données sensibles actuellement mises en cache et les mécanismes de journalisation.
4. Exécuter les tests V16 et établir une référence de non-régression.
5. Produire la matrice rôle × communauté × domaine × action.

### Étape 1 — Fondations
- Modèle de données des personnes, familles, liens familiaux, communautés, nominations et commissions.
- RLS et journalisation conçues avant les écrans.
- Tests négatifs prouvant qu'un utilisateur d'une communauté ne peut pas lire les données d'une autre.

### Étape 2 — Dossiers
- Répertoire des fidèles et dossiers individuels.
- Liens familiaux et vues de composition familiale.
- Historique et correction des données.

### Étape 3 — Gouvernance et commissions
- Organigramme, mandats, réunions, décisions, rapports des commissions et secrétariat.

### Étape 4 — Modules spécialisés
- Accompagnement pastoral restreint.
- Solidarité/action sociale.
- Offrandes uniquement.
- Patrimoine et logistique.

### Étape 5 — Consolidation
- Tableaux de bord, exports, documentation, tests de sécurité, tests mobiles et recette utilisateur.

## 7. Conditions de mise en production

Aucun déploiement de production ni aucune migration de production ne sera déclenché simplement parce que le code compile. Il faudra :
- tests automatiques et tests de non-régression V16 ;
- tests RLS positifs et négatifs avec plusieurs rôles et communautés ;
- revue des exports et de la protection des données sensibles ;
- sauvegarde vérifiée et procédure de restauration ;
- recette sur téléphone Android et connexion instable ;
- validation explicite avant fusion vers `main` et publication.

## 8. Points restant à confirmer par audit, pas à deviner

- Noms exacts des huit communautés tels qu'enregistrés en production.
- Hiérarchie et délégations précises entre RD, SRD et C.O, si une hiérarchie formelle existe.
- Niveaux de consultation des dossiers individuels par chaque autorité.
- Qui peut consulter et modifier les données sacramentelles.
- Qui est autorisé à accéder aux dossiers pastoraux et sociaux nominatifs.
- Durées de conservation et procédures de rectification/suppression.
- Schéma Supabase de production réellement appliqué et capacité effective de sauvegarde/restauration.
