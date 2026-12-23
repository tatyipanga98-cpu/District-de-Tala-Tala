# V17 — Modèle de données cible (proposition, non déployée)

Date : 23 décembre 2026  
Branche : `v17/fondations-dossiers`  
Statut : conception logique à valider — **aucune migration SQL appliquée**.

## 1. Principes non négociables

1. Préserver intégralement les tables, identifiants, validations, rapports et données V16.
2. Ajouter les domaines V17 sans réécrire les tables historiques.
3. Réutiliser `communities.id` comme référence territoriale ; ne pas créer un second référentiel des huit communautés.
4. Séparer identité administrative, liens familiaux, suivi pastoral et données d'offrandes.
5. Refuser par défaut tout accès non explicitement accordé ; appliquer les droits dans PostgreSQL/RLS et non uniquement dans l'interface.
6. Ne jamais considérer le rôle technique existant comme une preuve d'une fonction organisationnelle. RD, SRD et C.O sont des fonctions à attribuer explicitement après validation.
7. Pas de données pastorales confidentielles dans les caches hors ligne génériques.
8. Pas de données personnelles ou familiales dans les vues consolidées par défaut ; utiliser des agrégats et des seuils anti-réidentification.
9. Ne pas collecter une information parce qu'elle pourrait être utile un jour. Finalité, base de traitement, visibilité, durée de conservation et responsable doivent être documentés.
10. La V17 n'est pas autorisée à écrire dans la base avant validation formelle du modèle, de la matrice d'accès et du plan de retour arrière.

## 2. Frontière de projet à confirmer

L'audit a trouvé V16 Tala-Tala et EG2026 dans le même projet Supabase `kpdyowuhxekajsbnormp`. Cette cohabitation doit être traitée comme un risque de cloisonnement.

Avant migration :
- confirmer que cette cohabitation est intentionnelle et durable ;
- confirmer que les comptes Auth et les identifiants de profils des deux applications ne sont pas interchangeables ;
- établir une séparation des schémas, fonctions, secrets, rôles API et journaux ;
- tester qu'un compte EG2026 ne peut lire ni modifier aucune donnée Tala-Tala et inversement ;
- envisager des projets Supabase séparés à terme, mais ne pas déplacer les données dans ce chantier sans projet de migration dédié et approuvé.

## 3. Modèle logique proposé

Les noms ci-dessous sont des noms de conception. Ils ne sont pas encore des tables créées.

### 3.1 Répertoire des fidèles — schéma exposé `public`

#### `faithful_people`
Un enregistrement par personne connue du district.

Champs proposés :
- `id` UUID, clé primaire ;
- `community_id` UUID, FK vers `public.communities(id)`, obligatoire ;
- `family_id` UUID nullable, FK vers `families(id)` ;
- `first_name`, `last_name` ; autres noms facultatifs si réellement nécessaires ;
- `preferred_name` facultatif ;
- `birth_date` nullable (ne pas demander l'âge calculé) ;
- `phone`, `email`, `address_text` facultatifs, accès restreint ;
- `record_status` : `draft`, `active`, `archived`, `merged` ;
- `verification_status` : `declared`, `partially_verified`, `verified`, `to_confirm` ;
- `created_by`, `updated_by`, `created_at`, `updated_at`.

Règles :
- Ne pas imposer l'unicité du nom ou du téléphone : les homonymes et numéros partagés existent.
- Ajouter un identifiant de rapprochement uniquement après étude des doublons ; ne pas fusionner automatiquement sur nom/date de naissance.
- Les dates inconnues restent NULL ; absence de donnée ne signifie pas absence de baptême, scellement ou autre étape.
- Les champs sacramentels ne doivent pas être visibles par tous les utilisateurs du répertoire. Les stocker dans un domaine à accès contrôlé, ou appliquer des colonnes/tableaux distincts avec droits vérifiés.
- Toute fusion est une opération administrative auditée, réversible autant que possible et jamais déclenchée automatiquement.

#### `families`
Un groupe familial administratif, qui ne constitue pas une preuve juridique de parenté.

Champs :
- `id` UUID ;
- `display_label` facultatif (ex. nom usuel du foyer) ;
- `community_id` UUID, communauté de rattachement administratif ;
- `status` : `active`, `archived` ;
- `created_by`, `updated_by`, timestamps.

Un foyer peut contenir des membres de communautés différentes : le `community_id` de la famille ne doit donc pas devenir une autorisation d'accès aux dossiers individuels. Les droits sur chaque personne restent calculés depuis son propre `community_id`.

#### `family_relationships`
Relations explicites entre deux dossiers, sans déduire une relation d'une simple appartenance au même foyer.

Champs :
- `id` UUID ;
- `family_id` UUID ;
- `person_id` UUID ;
- `related_person_id` UUID ;
- `relationship_type` contrôlé : `parent_of`, `child_of`, `spouse_of`, `guardian_of`, `other_declared` ;
- `verification_status` : `declared`, `verified`, `to_confirm` ;
- `valid_from`, `valid_to` facultatifs ;
- `recorded_by`, timestamps.

Contraintes :
- Interdire `person_id = related_person_id`.
- Prévenir les doublons logiques et les cycles parent-enfant par validation transactionnelle.
- Les relations sont déclarées et vérifiables ; ne pas inférer une filiation, un mariage ou une tutelle à partir du nom ou de l'adresse.
- Une relation ne donne jamais accès automatiquement au dossier privé de l'autre personne.
- Pour les mineurs, les droits de consultation par un représentant légal doivent être définis explicitement et vérifiés ; ne pas assimiler automatiquement parent déclaré et accès complet.

### 3.2 Historique administratif et sacramentel

#### `faithful_milestones`
Événements structurés et datés (par exemple arrivée dans la communauté, transfert, saint-baptême d'eau, saint-scellé, participation à un ministère), sans transformer les inconnues en valeurs négatives.

Champs :
- `id`, `person_id`, `community_id` ;
- `milestone_type` contrôlé ;
- `event_date` nullable ;
- `status` : `declared`, `documented`, `verified`, `to_confirm`, `corrected` ;
- `source_reference` facultative (référence documentaire interne, jamais URL publique) ;
- `recorded_by`, `verified_by`, timestamps.

Accès à ces éléments à valider séparément : ce ne sont pas des champs généraux du profil. Les pièces justificatives éventuelles seront dans un stockage privé, avec URL signée courte durée et journal d'accès.

### 3.3 Suivi pastoral — schéma privé, hors Data API directe

#### `private.pastoral_cases`
Dossier de suivi minimal, ouvert uniquement lorsqu'une finalité précise existe :
- identifiant, personne concernée, communauté, type de suivi contrôlé, état, responsable autorisé, dates d'ouverture/clôture ;
- pas de champ de jugement subjectif ni de notation de la personne ;
- pas de détails sensibles dans les titres, notifications ou journaux ordinaires.

#### `private.pastoral_notes`
Notes confidentielles séparées des données administratives :
- identifiant du dossier, auteur, date, contenu chiffré au repos selon les garanties de la plateforme et politiques de sauvegarde ;
- visibilité par liste nominative d'autorisations explicites et datées ;
- audit des consultations, exports, créations et modifications ;
- conservation limitée, revue périodique et procédure de rectification/suppression selon les règles applicables.

Accès uniquement par une fonction serveur/RPC étroitement contrôlée ou un service dédié, jamais par une politique générale `authenticated`. Si les fonctions d'accès ne peuvent pas prouver le rôle, la communauté et l'autorisation nominative, la fonctionnalité reste désactivée. Aucun accès automatique pour RD/SRD/C.O, RC ou commission.

### 3.4 Offrandes — module limité aux offrandes

#### `offering_periods`
Périodes de déclaration : dates, libellé, état d'ouverture/clôture et responsable de validation.

#### `offering_entries`
Déclaration agrégée par communauté, période et catégorie :
- `community_id`, `period_id`, `category_id` ;
- `amount` numérique positif ou nul ;
- `currency` strictement `CDF` ou `USD` ;
- `status` : `draft`, `submitted`, `checked`, `validated`, `needs_correction`, `voided` ;
- auteur, vérificateur, valideur, dates et motif de correction.

Ne pas mélanger CDF et USD, ni les convertir automatiquement. Pas de dépenses, salaires, budgets généraux, dettes, fournisseurs, comptes bancaires ou comptabilité générale. L'intégration avec les montants existants de `reports.offering_fc` / `offering_usd` doit être une lecture/migration contrôlée, sans réécriture de l'historique.

#### `offering_categories`
Référentiel des catégories approuvées par le district, avec dates de validité et statut actif.

### 3.5 Gouvernance et commissions

#### `district_appointments`
Registre des fonctions/mandats : fonction, titulaire, dates de validité, statut, autorité de nomination, référence de décision. Le modèle doit autoriser plusieurs mandats successifs et garder l'historique.

Les fonctions organisationnelles `RD`, `SRD`, `CO`, `RC` et responsables de commissions sont des données de gouvernance, pas des rôles SQL. Une table de correspondance vers les rôles techniques ne sera créée qu'après validation expresse des droits.

#### `commission_reports`
Comptes rendus des commissions, destinataires directs RD, SRD et C.O selon la règle donnée. Le RC n'est pas ajouté comme destinataire par défaut. Accès exact à valider avant activation.

### 3.6 Audit transversal

#### `private.audit_events`
Journal d'événements sensibles append-only :
- acteur Auth, action, ressource, identifiant de ressource, horodatage, résultat, motif et contexte minimal ;
- inclure consultation de notes pastorales, export, changement d'autorisation, fusion de dossiers et correction ;
- ne jamais copier le contenu d'une note pastorale ni des données personnelles complètes dans le journal ;
- aucun droit UPDATE/DELETE pour les utilisateurs applicatifs ordinaires ; accès aux auditeurs désignés uniquement.

Le journal V16 existant est conservé. Pas de remplacement ou de renommage de `audit_log` / `admin_audit_log` dans cette phase.

## 4. Règles d'accès à traduire en RLS

- RC : accès au répertoire des personnes dont `community_id` correspond à sa communauté active ; pas d'accès aux notes pastorales ; liens familiaux visibles uniquement si toutes les personnes impliquées sont dans son périmètre ou si une exception explicite est approuvée.
- District : tableaux consolidés en agrégats ; accès nominatif limité aux tâches explicitement autorisées ; aucune ouverture globale des notes pastorales.
- Commission : accès à ses objets de commission et aux rapports déjà autorisés par V16 ; aucun accès par héritage à la totalité des dossiers individuels.
- RD/SRD/C.O : les droits de chaque fonction restent à valider ; aucune assimilation automatique aux rôles `district_admin`, `district_leader` ou `district_deputy`.
- Fidèles sans compte : aucun accès direct à Supabase Auth ou au Data API en V17 initiale.
- Administrateur technique : accès opérationnel journalisé, distinct d'un droit pastoral de consultation.
- `service_role` : jamais dans le navigateur, jamais dans une application mobile/PWA, jamais distribué aux comptes utilisateurs.

## 5. Index et intégrité

Prévoir après validation :
- index sur chaque FK et les filtres RLS réellement utilisés (`community_id`, `person_id`, `family_id`, `period_id`, statuts) ;
- contraintes CHECK pour valeurs contrôlées et montants ;
- clés étrangères avec stratégie de suppression restrictive ; préférer archivage à suppression en cascade ;
- timestamps UTC ;
- opérations de création/validation/correction en transaction ;
- contrôle anti-doublon assisté, jamais fusion automatique ;
- contraintes uniques partielles pour une déclaration active par période/communauté/catégorie/devise si cette règle est validée.

## 6. Ordre de réalisation recommandé

1. Isoler et tester la frontière EG2026 / Tala-Tala.
2. Stabiliser identité des profils et correspondance des rôles techniques existants.
3. Créer le registre minimal des fidèles et tests RLS communautaires.
4. Ajouter familles et relations avec contrôle de confidentialité.
5. Ajouter étapes administratives/sacramentelles.
6. Définir stockage privé et cycle de vie des documents.
7. Construire le module d'offrandes et le rapprochement historique.
8. Déployer le suivi pastoral en dernier, après revue de confidentialité et tests d'accès négatifs.
9. Ajouter gouvernance, commissions et agrégats district selon les droits validés.

## 7. Décisions bloquantes avant migration

- Confirmation de la cohabitation EG2026 / Tala-Tala dans le même projet.
- Attribution des fonctions RD, SRD, C.O, RC aux personnes/comptes et définition des droits précis.
- Confirmation des champs d'identité réellement nécessaires et des règles de vérification.
- Validation des catégories d'offrandes, des périodes et du circuit de validation.
- Politique de conservation, rectification, accès et clôture des notes pastorales.
- Désignation des responsables autorisés à consulter et auditer les données confidentielles.
- Stratégie de stockage privé et de sauvegarde testée.

**Ce document est une proposition de conception. Il ne constitue ni une migration exécutable ni une autorisation de modifier la base de production.**
