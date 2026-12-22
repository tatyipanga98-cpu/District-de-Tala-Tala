# Audit Supabase — état réel après réactivation

Date : 23 décembre 2026  
Projet contrôlé : `kpdyowuhxekajsbnormp`  
Nom Supabase : `tatyipanga98@gmail.com`  
Région : `eu-central-1`  
État vérifié : `ACTIVE_HEALTHY`  
Branche Git de travail : `v17/fondations-dossiers`

## 1. Méthode et limites

Contrôle effectué en lecture seule à partir des métadonnées Supabase, du catalogue PostgreSQL, des politiques RLS, de l'historique des migrations, des Edge Functions et des contrôles de sécurité Supabase. Aucune donnée métier nominative n'a été extraite. Aucune migration, écriture, modification de configuration ou déploiement n'a été effectué.

Les résultats décrivent l'état observé au moment du contrôle. Ils ne remplacent pas des tests d'accès avec des comptes de chaque rôle ni une revue exhaustive du code client.

## 2. Structure réelle constatée

Le schéma `public` contient deux ensembles fonctionnels dans le même projet :

- **District de Tala-Tala / V16** : `communities`, `profiles`, `activity_types`, `servants`, `reports`, `report_officiants`, `religious_acts`, `report_controls`, `report_validations`, `audit_log`, `admin_audit_log`, `api_operations`.
- **EG2026** : notamment `eg26_profiles`, `fields`, `delegates`, `diagnostics`, `workshops`, `workshop_restitutions`, `recommendations`, `tasks`, `documents`, `sessions`, `attendance`, `deliverables`, `eg2026_workspace`, `eg2026_members`, `eg26_activity_log`, `eg26_settings`.

Les tables publiques observées ont RLS activé. La table `api_operations` n'a toutefois aucune politique RLS déclarée ; avec RLS activé, l'accès via les rôles API ordinaires est donc refusé par défaut, sauf accès privilégié côté serveur.

**Point d'architecture à trancher avant V17 :** le projet Supabase ciblé héberge simultanément les données V16 Tala-Tala et EG2026. Les deux domaines utilisent des profils, rôles, politiques et fonctions distincts. Il faut confirmer que ce partage est intentionnel et documenter une frontière d'accès stricte avant d'ajouter des données personnelles, familiales ou pastorales. Ne pas déplacer, supprimer ou fusionner les données existantes.

## 3. Données V16 observées (agrégats uniquement)

- 8 communautés actives : Makambo 1, Makambo 2, Révélation, Règne, Source de vie, Tala-Tala 1, Tala-Tala 2 et Temps.
- 4 profils actifs observés : 1 `district_admin`, 1 `commission` et 2 `community_clerk`.
- Aucun profil `district_leader`, `district_deputy` ou `community_leader` n'a été observé dans l'agrégat des profils au moment du contrôle.
- 998 rapports : 952 `validated`, 12 `submitted`, 20 `in_control`, 10 `checked`, 2 `draft`, 2 `needs_correction`.
- Aucun enregistrement de responsable n'a été renvoyé par l'agrégat de la table `servants`.
- Aucune ligne de bucket n'est configurée dans `storage.buckets`.

Les rapports existants contiennent déjà les champs d'offrandes `offering_fc` et `offering_usd`. Il s'agit de montants attachés aux rapports, et non d'un module autonome d'offrandes avec workflow de déclaration, contrôle, validation et correction.

## 4. Migrations et fonctions

L'historique Supabase retourne 26 migrations, couvrant les évolutions V16 et EG2026 jusqu'aux migrations du 25 novembre 2026. Aucune migration V17 n'est présente dans cet historique.

Deux Edge Functions sont actives et exigent un JWT :
- `swift-api`, version 7 ;
- `admin-create-user`, version 3.

Les deux fonctions déclarent `Access-Control-Allow-Origin: *`. Cette configuration doit être revue et restreinte aux origines réellement nécessaires, après inventaire des domaines et environnements. Le JWT requis est une protection utile, mais ne justifie pas à lui seul une origine CORS ouverte.

La fonction `swift-api` vérifie le profil `district_admin` actif pour les opérations de création et de réinitialisation ; elle écrit des événements dans `admin_audit_log` et applique une limite de cinq réinitialisations par heure et par administrateur. La fonction `admin-create-user` vérifie un profil EG2026 administrateur actif et supprime le compte Auth si la création du profil échoue ; aucun journal d'audit ni limite de fréquence n'est visible dans son code actuel. Ajouter ces contrôles après tests et décision, sans changer les fonctions en production dans le cadre de cet audit.

## 5. RLS : règles V16 importantes observées

- Les profils sont lisibles par leur titulaire ou par `district_admin` ; la modification est réservée à `district_admin`.
- Les rapports sont lisibles par la commission, ses adjoints et les rôles de direction du district, ou par les utilisateurs de leur propre communauté selon `current_community_id()`.
- La création d'un rapport est limitée aux rôles communautaires de leur communauté ou à la commission pour la transcription, avec statut initial `draft`.
- Les rapports validés sont protégés contre la modification ordinaire ; les mises à jour sont encadrées par le statut et le rôle.
- Les actes religieux et officiants héritent de la portée du rapport parent.
- Les responsables (`servants`) sont lisibles par tout profil dont le rôle courant n'est pas nul ; les insertions et modifications sont réservées à la commission, à ses adjoints ou à l'administrateur du district.
- Les communautés et types d'activité sont lisibles par les profils authentifiés ayant un rôle courant.

À noter : les responsables de district et la commission ont actuellement une lecture transversale de certains rapports et éléments liés. Cette règle existante ne doit pas être transposée automatiquement aux dossiers individuels, familiaux ou pastoraux de V17. Le principe V17 reste : RC limité à sa communauté ; vue consolidée du district sans accès automatique aux notes pastorales confidentielles.

## 6. Alertes de sécurité Supabase

Le contrôle Supabase ne remonte **aucun problème de sévérité critique** au moment de l'audit. Il remonte néanmoins des avertissements à traiter :

1. **Protection des mots de passe compromis désactivée** (Auth / Leaked Password Protection).
2. **Six fonctions `SECURITY DEFINER` exécutables par `authenticated`** signalées par l'advisor : `eg26_role()`, `get_secretariat_stats()`, `mark_password_changed()`, `review_report(jsonb)`, `revoke_user_sessions(uuid)`, `save_report(jsonb)`. Il faut examiner leurs corps, leurs contrôles internes et leurs privilèges exacts avant de décider de révoquer `EXECUTE` ou de modifier leur mode de sécurité. Ne pas appliquer une révocation globale qui casserait l'application.
3. **Politiques permissives multiples** sur plusieurs tables EG2026. PostgreSQL combine les politiques permissives par OR ; les règles doivent être examinées ensemble pour vérifier qu'aucune politique ne crée une portée plus large que prévu.
4. **Fonctions SECURITY DEFINER** dans les schémas `public` et `private` utilisent des configurations `search_path` différentes ; plusieurs ont un `search_path` vide explicitement fixé, tandis que `eg26_role()` et des triggers utilisent `public`. Vérifier les références pleinement qualifiées et les privilèges avant toute modification.
5. **Clés étrangères sans index couvrant** signalées sur plusieurs tables V16 (notamment `audit_log.actor_id`, `profiles.community_id`, `reports.activity_type_id`, `reports.corrected_from`, `servants.community_id` et des tables enfants). À prioriser selon les plans d'exécution réels ; ne pas créer d'index en production sans validation.
6. Plusieurs avertissements de politiques permissives multiples concernent EG2026 ; certains contrôles de lint portent aussi sur des schémas de sauvegarde. Distinguer les objets actifs des archives avant toute intervention.

## 7. Conséquences pour la conception V17

Le schéma réel confirme que V17 doit être **additive** et préserver les tables et workflows V16 existants. À ce stade, le schéma public ne contient pas de registre de tous les fidèles, de dossiers familiaux, de liens parent-enfant, de suivi pastoral dédié, ni de tables propres à un registre d'offrandes autonome.

Avant de proposer une migration :
1. confirmer la frontière attendue entre Tala-Tala et EG2026 dans ce projet Supabase ;
2. inventorier et tester les politiques RLS avec un compte par rôle existant ;
3. vérifier les fonctions SECURITY DEFINER signalées et les Edge Functions ;
4. définir les rôles V17 et les règles de confidentialité, sans assimiler automatiquement RD, SRD, C.O ou RC aux rôles techniques existants ;
5. définir la stratégie de stockage privé (buckets, politiques, URLs signées) avant tout dépôt de pièces ou de photos ;
6. préparer sauvegarde vérifiable, plan de retour arrière et tests transactionnels ;
7. soumettre les migrations à validation avant toute exécution.

## 8. Hors périmètre effectué

Aucune donnée n'a été modifiée. Aucun bucket créé. Aucune politique ou fonction changée. Aucun mot de passe modifié. Aucun test de connexion réalisé avec les comptes utilisateurs. Aucun déploiement Vercel/GitHub vers `main` ou la production.
