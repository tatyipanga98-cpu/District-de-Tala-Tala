# V17 — Décision d'architecture : cohabitation sur Supabase Free

Date : 23 décembre 2026  
Branche : `v17/cohabitation-supabase-free`  
Statut : **architecture retenue pour conception et tests locaux ; aucune modification de la base active**.

## 1. Décision

V17 cohabitera avec V16 et EG2026 dans le projet Supabase existant `kpdyowuhxekajsbnormp`. Aucun nouveau projet Supabase n'est requis. Cette décision tient compte de la contrainte du forfait Free.

La cohabitation est logique, pas une isolation physique. Elle doit donc être conçue comme trois applications distinctes partageant une infrastructure Postgres/Auth/Storage, avec des frontières explicites au niveau des objets, des permissions et des opérations.

## 2. Invariants de non-régression

- Ne pas renommer, supprimer, recréer ou modifier les tables V16 et EG2026.
- Ne pas modifier leurs politiques RLS, fonctions, triggers, Edge Functions, buckets, utilisateurs ou paramètres Auth dans le chantier V17.
- Ne pas réutiliser les rôles de `public.profiles` comme rôles V17.
- Ne pas modifier les huit enregistrements de `public.communities` ; V17 référence leurs UUID existants.
- Ne pas copier de données V16/EG2026 dans V17 automatiquement.
- Ne jamais inclure de clé secrète/service_role dans le navigateur ou Git.
- Les migrations V17 ne peuvent créer/modifier que des objets portant le préfixe `v17_` ou appartenant au bucket V17 explicitement nommé.
- Les scripts de rollback ne ciblent que les objets V17 créés par la migration concernée. Aucun `DROP SCHEMA public CASCADE`, `TRUNCATE`, `DROP TABLE` générique ni modification globale de privilèges.

## 3. Cloisonnement des identités

Supabase Auth reste le fournisseur d'identité commun, mais une connexion ne vaut pas autorisation V17.

V17 possède ses propres tables de correspondance :
- `public.v17_user_roles` : rôles V17 attribués explicitement à un UUID Auth ;
- `public.v17_community_assignments` : mandats communautaires V17 ;
- aucune attribution automatique à partir de `public.profiles.role`, `eg26_profiles`, `user_metadata`, du nom ou de l'adresse e-mail.

Un même UUID Auth peut, après attribution explicite, accéder à plusieurs applications ; ses permissions restent indépendantes dans chaque application. Les profils V16 et EG2026 ne sont ni importés ni interprétés par V17.

## 4. Frontière des données

### Tables exposées V17
Les tables opérationnelles exposées dans `public` portent le préfixe `v17_`. Elles ont toutes RLS activée et des privilèges SQL explicites. Les noms de tables ne sont pas une frontière de sécurité à eux seuls.

### Données pastorales
Les notes pastorales sont exclues du premier lot. Elles ne seront pas créées tant qu'un modèle d'habilitation nominative, de conservation, d'audit et de consultation n'aura pas été approuvé. Aucun accès RD/SRD/C.O/RC/admin n'est implicite.

### Storage
Bucket privé `v17-private-files`. Aucun accès public. Les objets doivent avoir un chemin V17 non ambigu et des politiques fondées sur les mandats V17. Les fichiers sensibles ne sont pas téléchargeables via une URL permanente.

### Fonctions
Toute fonction V17 a un nom préfixé `v17_`. Les fonctions `SECURITY DEFINER` sont exceptionnelles, auditées individuellement, placées dans un schéma non exposé lorsque possible, avec `search_path` contrôlé et ACL EXECUTE minimales. Aucun changement aux six fonctions privilégiées déjà signalées dans le projet.

## 5. Modèle d'autorisation initial (deny by default)

- Utilisateur Auth sans ligne V17 : aucun accès aux données V17.
- RC : accès uniquement aux dossiers administratifs de sa communauté active, après affectation V17 explicite.
- RD, SRD et C.O : aucun accès nominatif par défaut ; vues agrégées seulement après validation du périmètre.
- Commission : aucun accès au répertoire général par défaut ; accès futur à ses propres rapports seulement.
- Administrateur technique : administration des comptes et paramètres, sans accès pastoral implicite.
- Notes pastorales, données sociales et exports nominatifs : désactivés dans le premier lot.
- Les permissions de lecture, création, modification, validation et export sont distinctes.

Les rôles V17 sont des identifiants techniques internes. La matrice fonctionnelle nominative reste à valider avant attribution réelle.

## 6. Limites de sécurité à reconnaître

Un projet Supabase partagé conserve un périmètre commun pour Auth, Postgres, extensions, quotas, sauvegardes, incidents et administration du Dashboard. Les préfixes ne protègent pas d'une clé privilégiée compromise ni d'un administrateur de projet. Le forfait Free n'apporte pas l'isolation physique d'un projet séparé.

Par conséquent :
- V17 ne doit jamais utiliser la clé service_role côté client ;
- les utilisateurs V17 n'obtiennent aucun privilège SQL direct ;
- les politiques RLS V17 sont testées via PostgREST avec des JWT distincts ;
- les fonctions et vues exposées sont inventoriées ;
- les tests de non-régression V16/EG2026 sont obligatoires ;
- si un besoin réglementaire ou opérationnel exige une séparation physique, la cohabitation devra être réévaluée.

## 7. Plan de livraison

1. Geler l'architecture V17 et créer une migration additive préfixée.
2. Vérifier la migration sur une base locale Supabase, jamais d'abord sur la production.
3. Tester RLS avec au minimum deux RC de communautés différentes, un compte sans rôle V17, un compte EG2026 seul et un compte V16 seul.
4. Vérifier Storage et RPC, y compris accès direct par API.
5. Lancer les tests de non-régression V16 et EG2026.
6. Examiner les advisors Supabase et les logs.
7. Appliquer la migration additive en production seulement après sauvegarde, validation du diff et confirmation de l'absence d'effet sur les objets historiques.
8. Déployer V17 derrière un accès restreint, puis ouvrir progressivement.

## 8. État actuel

Cette décision est documentée dans Git. À ce stade :
- aucune migration V17 n'a été appliquée ;
- aucune table n'a été créée dans le projet actif ;
- aucun compte ni rôle n'a été attribué ;
- aucune donnée n'a été copiée ;
- V16 et EG2026 restent inchangés ;
- aucun déploiement n'a été effectué.

La cohabitation est conçue, mais elle ne sera déclarée testée qu'après exécution des tests sur un environnement local/isolé puis vérification de la base active en lecture seule.

## 9. Bloc 2 — administration, commissions et rapports

Le prototype administratif est disponible dans `V17/prototype/admin.html`. Il appelle exclusivement la fonction Edge `v17-provision-role` pour lire le registre administratif et modifier les mandats. La liste des comptes est obtenue via Auth Admin côté serveur ; les clés privilégiées ne sont jamais exposées au navigateur.

La fonction Edge exige les secrets serveur suivants avant tout déploiement :
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (ou `SUPABASE_PUBLISHABLE_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY` (ou `SUPABASE_SECRET_KEY`)
- `V17_BOOTSTRAP_ADMIN_IDS` : liste séparée par des virgules d'UUID Auth autorisés à administrer les mandats ;
- `V17_ALLOWED_ORIGINS` : origines exactes du site de prévisualisation/de production autorisées, séparées par des virgules.

Les UUID d'administrateurs initiaux doivent être confirmés dans Supabase Auth par le propriétaire du projet. Aucun UUID n'est déduit d'un e-mail et aucun compte n'est promu automatiquement. Les secrets ne doivent être ni commités dans Git ni ajoutés au JavaScript du navigateur.

La migration `20261223000300_v17_commissions_reporting.sql` ajoute les commissions, leurs affectations et les rapports périodiques. RLS limite la lecture aux membres affectés ; le rapporteur ne peut modifier que ses brouillons ou rapports retournés. Un rapport soumis est verrouillé côté base. Les validations hiérarchiques et la console de rédaction des rapports restent à livrer avant utilisation opérationnelle.

Statut : interface et schéma ajoutés à la branche de travail ; déploiement des secrets, application des migrations et validation CI restent des prérequis avant toute activation réelle.
