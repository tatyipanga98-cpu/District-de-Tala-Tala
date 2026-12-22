# Audit V16 — premier passage pour préparer V17

Date : 23 décembre 2026
Branche : `v17/fondations-dossiers`
Périmètre : lecture du dépôt Git et état du projet Supabase via l'intégration disponible.
Statut : audit documentaire/statique partiel ; audit de production non terminé.

## 1. Architecture constatée

- L'application V16 est une PWA statique en HTML, CSS et JavaScript natif ; ce n'est pas une application Next.js.
- L'accès à Supabase est centralisé dans `js/api.js`, via Auth, PostgREST, RPC et Edge Function.
- Les écrans et règles de présentation sont principalement dans `js/app.js`.
- La synchronisation et la file d'attente hors connexion sont dans `js/data.js`.
- Le stockage local IndexedDB est géré dans `js/store.js`.
- Les règles de calcul, calendrier et PDF sont séparées dans `js/stats.js`, `js/schedule.js` et `js/pdf.js`.
- Les migrations SQL historiques sont présentes dans `migrations/`; les tests applicatifs sont dans `tests/`.

Conséquence : V17 doit être une évolution maîtrisée de cette architecture. Une réécriture technologique n'est pas justifiée à ce stade.

## 2. État de Supabase — blocage de l'audit réel

La lecture de l'état du projet Supabase `kpdyowuhxekajsbnormp` a retourné :
- statut : `INACTIVE`
- région : `eu-central-1`
- moteur PostgreSQL : 17.11.0.003

Les appels de lecture du schéma/migrations n'ont donc pas pu établir l'état réel de la base. Le dépôt documente notamment que la migration `001-v12-integrite-securite.sql` a déjà été appliquée en production et que la version réellement appliquée a différé par endroits du fichier versionné.

**Aucune restauration, migration, requête d'écriture ou opération de base n'a été exécutée.** Il faut que le propriétaire réactive le projet depuis le tableau de bord Supabase, en tenant compte des éventuels coûts, puis demander une nouvelle lecture du schéma et des migrations réellement enregistrées.

## 3. Constatations confirmées dans le code

### 3.1 Authentification et profils
- La session Supabase est conservée dans `localStorage` sous la clé `tt_session`.
- Le profil utilisateur est chargé depuis `public.profiles`.
- Le client distingue les rôles `community_clerk`, `community_leader`, `commission`, `commission_deputy`, `district_admin`, `district_leader` et `district_deputy`.
- Le code d'interface traite les rôles RD/SRD comme observateurs en lecture seule ; la sécurité effective dépend néanmoins des politiques et fonctions PostgreSQL.

### 3.2 Cache et fonctionnement hors connexion
- `js/data.js` met en cache le profil, les communautés, les types d'activités et les rapports accessibles à l'utilisateur.
- Les rapports sont récupérés avec leurs intervenants et actes religieux liés.
- Les éléments en attente de synchronisation sont conservés dans IndexedDB et filtrés par identifiant de compte.
- La déconnexion efface les caches profil/référentiels/rapports du compte, mais la file d'attente hors ligne est volontairement conservée.

**Décision de conception V17 :** ne pas brancher les dossiers individuels, familiaux, pastoraux ou sociaux sur ce cache générique. Ils nécessitent une analyse de menace distincte, un contrôle de durée de vie, une purge robuste à la déconnexion et au changement de compte, ainsi qu'une décision explicite sur leur disponibilité hors connexion.

### 3.3 Portée des rôles existants
- La migration `006-roles-observateurs.sql` accorde aux rôles `district_leader` et `district_deputy` la lecture de rapports sur toutes les communautés, sans droits d'écriture correspondants.
- La migration `005-journal-admin.sql` crée un journal limité à `reset_password` et `create_account`, consultable par `district_admin`.
- Ce journal n'est pas encore un journal général couvrant les consultations de dossiers sensibles, les exports, les modifications de dossiers familiaux ou les actions pastorales.
- Le rôle `district_admin` et les rôles observateurs existants ne doivent pas être réutilisés automatiquement comme synonymes des fonctions RD, SRD ou C.O sans validation de la matrice des permissions V17.

### 3.4 Rapports existants
- Les rapports utilisent une fonction RPC `save_report` et des contrôles SQL de transitions de statut.
- La migration 001 documente le verrouillage des rapports validés, l'officiant principal obligatoire et le maximum de cinq assistants.
- Les corrections sont liées aux fiches d'origine et ont un effet défini sur les statistiques.
- Les montants CDF et USD restent distincts dans les règles statistiques.

## 4. Risques et exigences avant d'ajouter des dossiers nominatifs

1. **RLS à concevoir avant l'interface :** chaque table V17 doit avoir des politiques explicites par rôle, communauté, domaine et sensibilité.
2. **Pas de confiance dans le seul filtrage JavaScript :** la séparation des communautés doit être imposée dans PostgreSQL.
3. **Notes pastorales :** stockage, accès et journalisation séparés des données administratives.
4. **Familles :** les liens familiaux ne doivent pas ouvrir automatiquement les dossiers privés des autres personnes.
5. **Données sacramentelles :** valeurs inconnues, déclarées, vérifiées et documentées doivent être distinguées ; une absence de donnée n'est pas une preuve d'absence.
6. **Journal d'audit :** ajouter un modèle couvrant au minimum les consultations sensibles, modifications, exports, validations et changements de permissions, sans y recopier inutilement les données personnelles.
7. **Hors connexion :** aucune donnée sensible nouvelle dans IndexedDB ou localStorage tant que le modèle de menace et la purge n'ont pas été validés.
8. **Exports :** appliquer les mêmes périmètres d'accès que les écrans et éviter les exports globaux par défaut.

## 5. Inventaire des migrations connues dans le dépôt

- `001-v12-integrite-securite.sql` : rapports, statuts, officiants, fonction transactionnelle `save_report`, restrictions d'écriture.
- `002-tests-transactionnels-base.sql` : tests transactionnels conçus pour annuler les modifications de test.
- `004-recu-territorial-unique.sql` : reçu territorial facultatif et unicité avec exception pour correction liée.
- `005-journal-admin.sql` : journal des actions administratives ciblées.
- `006-roles-observateurs.sql` : rôles d'observation du district.
- `export-definitions-production.sql` : export des fonctions et politiques réellement présentes en base.

Attention : les numéros de migrations ne suffisent pas à prouver l'ordre ou l'état appliqué en production. L'inventaire Supabase réel est obligatoire avant toute nouvelle migration.

## 6. Contrôles encore impossibles à conclure

En raison du statut INACTIVE de Supabase, les points suivants restent **non vérifiés** :
- schéma réel et colonnes actuellement présentes ;
- liste et historique des migrations effectivement appliquées ;
- politiques RLS effectives en production et éventuelles divergences avec les fichiers ;
- définitions exactes des fonctions et triggers ;
- présence et état des huit communautés, profils et rôles en base ;
- sauvegarde/restauration actuellement disponible ;
- résultats des Supabase Security Advisors.

Les tests Playwright du dépôt n'ont pas été exécutés dans cet environnement ; leur présence ne vaut pas preuve de réussite.

## 7. Prochaine séquence recommandée

1. Réactiver le projet Supabase depuis son tableau de bord, après vérification des implications de facturation.
2. Relancer uniquement des opérations de lecture : statut, tables avec colonnes/FK, migrations, fonctions, politiques RLS, Edge Functions et alertes de sécurité.
3. Comparer les définitions de production aux migrations du dépôt.
4. Construire et faire valider la matrice de permissions V17.
5. Concevoir le schéma relationnel V17 et ses tests RLS sur un environnement de développement isolé.
6. Préparer une migration additive uniquement après ces contrôles ; ne pas l'exécuter en production sans recette et validation explicites.

## 8. Limites de cet audit

Ce document décrit les éléments visibles dans le dépôt et le statut renvoyé par l'intégration Supabase. Il ne prétend pas certifier la sécurité de la base de production ni la conformité juridique de l'application.
