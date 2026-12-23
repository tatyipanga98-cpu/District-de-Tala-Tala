# V17 — Architecture applicative cible et frontières de modules

Date : 23 décembre 2026  
Statut : proposition d'architecture — non déployée, non connectée à un nouveau projet.

## 1. Décision de structure

La V17 est une évolution majeure du produit, mais ne doit pas être une réécriture risquée de V16 en une seule livraison. L'architecture cible est un **monolithe modulaire** : une application, une identité visuelle et une navigation cohérente, avec des domaines métier séparés, des contrats de données explicites et des autorisations appliquées côté serveur/base.

La technologie front-end définitive reste à arrêter après un prototype et une vérification des contraintes de déploiement. Le dépôt actuel est une PWA statique JavaScript ; aucune migration implicite vers Next.js ou autre framework n'est décidée dans ce document.

## 2. Couches

### Présentation
- interface responsive mobile-first ;
- navigation par espace fonctionnel ;
- composants de formulaire, tableau, fiche, historique et validation réutilisables ;
- états explicites : chargement, vide, erreur, accès refusé, hors connexion ;
- aucun masquage UI considéré comme une mesure de sécurité.

### Application / cas d'usage
Chaque action métier est une commande explicite : créer une fiche, corriger une donnée, rattacher un membre, déclarer une offrande, soumettre un rapport, valider, exporter. Les règles d'autorisation sont vérifiées à chaque commande.

### Domaine métier
Modules isolés :
1. Référentiel des communautés et gouvernance.
2. Dossiers individuels.
3. Familles et relations.
4. Services divins et activités (compatibilité V16).
5. Offrandes.
6. Commissions et secrétariat.
7. Solidarité/action sociale.
8. Patrimoine/logistique.
9. Suivi pastoral confidentiel, dernier module à activer.

### Infrastructure
- Supabase Auth pour les comptes nominatifs ;
- PostgreSQL/RLS pour l'autorisation des données ;
- fonctions serveur/RPC étroites pour les opérations sensibles ;
- Storage privé pour les pièces jointes ;
- journal d'audit append-only ;
- sauvegarde, restauration et supervision.

## 3. Frontières et dépendances

- Le référentiel des communautés est partagé comme identifiant territorial, pas comme permission globale.
- Le module familles dépend des personnes, mais ne peut élargir les droits sur leurs dossiers.
- Les étapes sacramentelles sont séparées du profil général.
- Le module d'offrandes ne dépend pas des notes pastorales ni des données sociales.
- Les commissions disposent de leurs objets et rapports ; leurs responsables transmettent directement au RD, SRD et C.O.
- Les notes pastorales ne sont jamais importées dans les listes, tableaux de bord, recherches générales, exports ordinaires ou caches hors ligne.
- Les services divins V16 restent un domaine distinct et conservent leurs identifiants, statuts et règles de validation.

## 4. Contrats d'API

Chaque endpoint/fonction doit :
- identifier l'acteur avec `auth.uid()` ;
- recalculer son rôle et son périmètre depuis des tables de référence fiables ;
- refuser les paramètres de communauté non autorisés ;
- retourner le minimum de colonnes nécessaire ;
- journaliser les actions sensibles sans enregistrer le contenu confidentiel ;
- fournir des erreurs stables et non bavardes ;
- gérer l'idempotence pour les actions pouvant être rejouées.

Les lectures d'une fiche, les recherches, les exports et les mutations sont des permissions distinctes. Une autorisation de lecture n'implique pas l'export ; une autorisation de saisie n'implique pas la validation.

## 5. Stratégie hors connexion

Phase initiale : aucun dossier personnel, familial, sacramentel, pastoral ou social en cache local. La V16 peut conserver son comportement historique pour ses rapports tant que les tests de non-régression le confirment.

Toute extension hors ligne exige :
- une liste blanche de données non sensibles ;
- chiffrement adapté au contexte client ;
- purge à la déconnexion, au changement de compte et à l'expiration ;
- gestion de conflit et révocation ;
- test sur téléphone partagé et appareil perdu.

## 6. Observabilité et qualité

- journal technique sans données personnelles en clair ;
- identifiant de corrélation pour les opérations serveur ;
- métriques d'erreur, latence, synchronisation et refus d'accès ;
- tests unitaires de domaine ;
- tests d'intégration DB/RLS avec plusieurs communautés ;
- tests de bout en bout mobile ;
- revue des dépendances et politique CSP/CORS ;
- sauvegarde et restauration testées.

## 7. Découpage de livraison

**Lot A — Socle :** projet isolé, Auth, communautés, mandats, audit, tests RLS.  
**Lot B — Répertoire :** personnes, recherche, fiches, historique, doublons assistés.  
**Lot C — Familles :** foyers, relations, permissions et contrôles mineurs.  
**Lot D — Activités :** continuité V16, calendrier et rapports de commissions.  
**Lot E — Offrandes :** déclarations, contrôles, validation, synthèses CDF/USD.  
**Lot F — Modules restreints :** solidarité, pastoral, pièces jointes, patrimoine.  
**Lot G — Consolidation :** exports, tableaux de bord, recette, documentation.

Chaque lot possède ses tests et sa validation ; aucun lot ne rend automatiquement les suivants accessibles.

## 8. Décisions techniques à prendre avant codage applicatif

- framework front-end et mode de rendu ;
- environnement de prévisualisation et hébergement ;
- projet Supabase cible et formule ;
- gestion des pièces jointes et sauvegardes ;
- règles détaillées d'accès des autorités du district ;
- besoins réels hors connexion ;
- exigences de conservation et de conformité applicables.

Aucune décision de facturation, aucun transfert de données et aucun déploiement ne sont inclus dans cette proposition.
