# V17 — Audit approfondi du cloisonnement EG2026 / Tala-Tala

Date : 23 décembre 2026  
Branche : `v17/fondations-dossiers`  
Projet inspecté : `kpdyowuhxekajsbnormp` — état `ACTIVE_HEALTHY`  
Statut : audit en lecture seule ; aucune modification de base, de fonction ou de déploiement.

## 1. Conclusion exécutive

**Le cloisonnement logique existe partiellement, mais l'isolation entre les deux applications n'est pas démontrée. Le projet Supabase partagé reste un bloqueur avant l'ajout des dossiers individuels, familiaux ou pastoraux V17.**

Constats nouveaux vérifiés :
- les deux applications utilisent le même projet PostgreSQL et le même espace Supabase Auth ;
- 2 identifiants Auth sont présents à la fois dans `public.profiles` (Tala-Tala) et `public.eg26_profiles` (EG2026) ;
- les deux applications ont des tables, des politiques RLS et des fonctions de rôle distinctes, mais un utilisateur commun peut potentiellement satisfaire les deux ensembles de politiques ;
- les tables `public` donnent le privilège SQL SELECT à `authenticated` ; c'est RLS qui filtre ensuite les lignes ;
- aucune table ou politique Storage n'est configurée ; aucun bucket n'existe ;
- aucune vue SQL n'a été trouvée dans les schémas applicatifs inspectés ;
- `api_operations` ne donne pas SELECT à `authenticated`, ce qui est cohérent avec son usage interne.

Aucun test d'accès réel avec les sessions des deux applications n'a été réalisé. Les constats de chevauchement sont des preuves de cohabitation d'identités, pas une preuve qu'une fuite de données a déjà eu lieu.

## 2. Identités et frontière Auth

Comptes de profils observés (comptages uniquement) :
- Tala-Tala : 2 `community_clerk`, 1 `commission`, 1 `district_admin`.
- EG2026 : 1 `delegue`, 1 `admin`.
- **Chevauchement : 2 mêmes UUID Auth dans les deux tables de profils.**

Conséquence : l'identité Auth n'est pas une frontière d'application. Une session peut être reconnue par les deux applications si les deux profils actifs existent. La séparation dépend donc entièrement des fonctions de rôle et des politiques de chaque table.

Décision nécessaire : confirmer si ce partage est intentionnel et durable. Si non, privilégier des projets Supabase distincts pour EG2026 et Tala-Tala, avec un plan de migration séparé et approuvé. Ne pas déplacer les données dans cette phase.

## 3. Politiques RLS : composition réelle

Les tables des deux applications sont dans `public`. Les politiques EG2026 s'appuient principalement sur `public.eg26_role()` et `eg26_profiles`; les politiques Tala-Tala s'appuient sur `private.current_role()`, `private.current_community_id()` et `profiles`.

C'est une séparation par logique de rôle, pas une séparation physique. Les politiques permissives multiples se combinent par OR. Une nouvelle politique ajoutée à une table existante pourrait donc élargir l'accès si elle n'est pas évaluée avec toutes les politiques déjà présentes.

Points observés :
- EG2026 utilise des politiques de lecture/écriture par rôle `admin` et `secretariat`, avec des accès particuliers pour `apotre` sur certains objets validés.
- Tala-Tala conserve ses politiques propres aux profils et à la communauté.
- Les fonctions `eg26_role()` et `private.current_role()` lisent des tables de profils différentes ; elles ne prouvent pas à elles seules que l'appelant est exclusivement membre d'une seule application.
- La fonction `get_secretariat_stats()` est exécutable par `authenticated` et renvoie des agrégats si l'utilisateur possède un profil EG26 actif. Son contrôle est EG2026, mais il n'établit pas une frontière Auth distincte.
- Les deux applications partagent le catalogue public et les privilèges de schéma du projet.

**Risque de conception :** un compte commun, ou une future politique trop large, peut ouvrir un chemin d'accès transversal. Les tests ISO-01 à ISO-06 du plan RLS restent obligatoires sur un environnement isolé avec comptes de test.

## 4. Privilèges SQL et Data API

Lecture des privilèges de tables :
- `anon` ne possède pas SELECT sur les tables applicatives publiques observées.
- `authenticated` possède SELECT sur les tables applicatives publiques ; les politiques RLS déterminent les lignes visibles.
- `authenticated` ne possède pas SELECT sur `api_operations`.
- Aucun droit d'écriture `anon` n'a été trouvé sur ces tables.

La valeur de configuration PostgREST `pgrst.db_schemas` n'était pas exposée par la requête SQL de diagnostic. **Il est donc impossible de conclure, depuis cette seule requête, à la liste effective des schémas exposés dans les réglages Data API du tableau de bord.** Vérification manuelle requise dans les paramètres Data API.

Le schéma `private` doit rester hors des schémas exposés. Les fonctions de contrôle qui y résident ne doivent pas être publiées comme RPC.

## 5. Fonctions privilégiées

Les fonctions Tala-Tala suivantes sont `SECURITY DEFINER` dans `private` et ont un `search_path` vide avec références qualifiées : `current_role()`, `current_community_id()`, `can_edit_children(uuid)`, `is_commission()`. Cette configuration est plus sûre contre la résolution d'objets malveillants, mais leurs droits EXECUTE restent à limiter au strict nécessaire après tests. Le fait qu'une fonction soit dans `private` ne remplace pas une vérification de son exposition et de ses ACL.

Les fonctions EG2026 et V16 suivantes sont `SECURITY DEFINER` dans `public`, exécutables par `authenticated` :
- EG2026 : `eg26_role()`, `get_secretariat_stats()`.
- Tala-Tala : `mark_password_changed()`, `review_report(jsonb)`, `revoke_user_sessions(uuid)`, `save_report(jsonb)`.

ACL observées : ces six fonctions accordent EXECUTE à `authenticated`, pas à `anon`. Les corps de `review_report`, `revoke_user_sessions` et `save_report` contrôlent explicitement l'identité et le rôle. `mark_password_changed()` ne met à jour que le profil correspondant à `auth.uid()`. `get_secretariat_stats()` vérifie l'existence d'un profil EG26 actif avant de renvoyer des agrégats. Ces contrôles réduisent le risque, mais il faut encore tester les appels croisés avec les deux profils présents.

Ne pas révoquer ces ACL globalement : l'application V16 en dépend probablement. Une correction éventuelle doit être ciblée, testée en préproduction et accompagnée d'une non-régression.

## 6. Storage, vues et Edge Functions

- Buckets Storage : aucun.
- Politiques Storage : aucune.
- Vues dans `public` / `private` : aucune observée.
- Edge Functions : `swift-api` et `admin-create-user`, JWT requis selon l'audit précédent.
- Les deux fonctions déclarent `Access-Control-Allow-Origin: *` selon l'inspection précédente. Préparer une liste d'origines exactes puis restreindre CORS après validation des domaines de production et de prévisualisation. Ne pas modifier les fonctions dans cette phase.

Aucun stockage de photos, documents familiaux ou pièces sensibles ne doit être activé avant définition d'un bucket privé et de politiques Storage vérifiées.

## 7. Décisions et actions bloquantes

1. Confirmer si EG2026 et Tala-Tala doivent durablement partager le même projet Supabase.
2. Si le partage est maintenu : documenter les deux profils, les comptes communs, les règles de double appartenance et les tests d'accès croisés.
3. Si le partage n'est pas voulu : préparer une séparation en projets distincts, sans déplacement improvisé.
4. Vérifier dans le Dashboard la liste exacte des schémas exposés par la Data API.
5. Exécuter ISO-01 à ISO-06 en préproduction avec des comptes fictifs distincts et un compte double profil.
6. Restreindre les origines CORS des Edge Functions après inventaire des domaines.
7. Concevoir V17 dans un schéma non exposé par défaut ou dans une base séparée, sans hériter des politiques V16/EG2026.
8. Conserver les fonctions existantes tant que les tests de non-régression ne démontrent pas qu'une modification est sûre.

## 8. Limites de cet audit

Audit de catalogue, de privilèges, de politiques, de fonctions, de vues et de Storage en lecture seule. Pas de test REST/HTTP avec JWT réels, pas d'impersonation de comptes, pas de modification de données, de politique, de fonction, de secret, de bucket ou de paramètre de projet.

**Verdict : ne pas lancer les tables personnelles V17 dans ce projet partagé avant décision sur la frontière EG2026/Tala-Tala et validation des tests d'isolation.**
