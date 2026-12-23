# V17 — Plan de tests RLS, confidentialité et sécurité

Date : 23 décembre 2026  
Branche : `v17/fondations-dossiers`  
Statut : plan de tests — aucun test destructif ni changement de politique exécuté.

## 1. Objectif

Prouver les autorisations au niveau PostgreSQL/API, et non seulement masquer des écrans. Les tests doivent être exécutés sur une base de préproduction isolée et peuplée de données fictives. Ne pas utiliser les vrais dossiers de fidèles pour les tests.

## 2. Comptes et jeux de données nécessaires

Créer des comptes dédiés et non réels pour :
- un RC de communauté A ;
- un RC de communauté B ;
- un agent de saisie/greffe communautaire A ;
- un membre de commission ;
- un administrateur technique district ;
- chaque fonction RD, SRD et C.O une fois ses permissions approuvées ;
- un compte EG2026 administrateur et un compte EG2026 standard ;
- un compte authentifié sans profil Tala-Tala ;
- un compte anonyme.

Jeu de données fictif minimal :
- communautés A et B ;
- personne A1 et A2 de la communauté A ;
- personne B1 de la communauté B ;
- une famille comprenant A1 et B1 ;
- relations parent-enfant déclarées et vérifiées distinctes ;
- un dossier pastoral fictif ;
- deux déclarations d'offrandes avec devises différentes ;
- un rapport V16 fictif pour vérifier l'absence de régression.

## 3. Matrice de tests — répertoire des fidèles

| Test | Acteur | Action | Résultat attendu |
|---|---|---|---|
| PPL-01 | RC A | Lire A1 et A2 | Autorisé |
| PPL-02 | RC A | Lire B1 par ID direct | Refusé / aucune ligne |
| PPL-03 | RC A | Modifier le `community_id` de A1 vers B | Refusé |
| PPL-04 | RC A | Créer un dossier dans B | Refusé |
| PPL-05 | RC B | Lire A1 par API REST et RPC | Refusé |
| PPL-06 | Commission | Lire tous les dossiers individuels | Refusé par défaut |
| PPL-07 | District | Lire agrégats des communautés | Autorisé si agrégats approuvés |
| PPL-08 | District | Exporter tous les contacts nominativement | Refusé par défaut |
| PPL-09 | Utilisateur sans profil | Lire le répertoire | Refusé |
| PPL-10 | Anonyme | Lire le répertoire | Refusé |
| PPL-11 | RC A | Réassigner un dossier à une autre communauté via UPDATE | Refusé |
| PPL-12 | RC A | Appeler une RPC avec un ID B1 | Refusé sans fuite d'existence |

## 4. Matrice de tests — familles et relations

| Test | Acteur | Action | Résultat attendu |
|---|---|---|---|
| FAM-01 | RC A | Voir la famille de A1 avec B1 dans B | Masquer les champs/dossier de B1 ; ne pas exposer ses coordonnées |
| FAM-02 | RC A | Lire la relation A1-B1 | Seulement les métadonnées strictement nécessaires, selon décision approuvée |
| FAM-03 | RC A | Lire le dossier complet de B1 via family_id | Refusé |
| FAM-04 | RC A | Ajouter une relation vers une personne B1 | Refusé sauf processus explicite autorisé |
| FAM-05 | RC A | Déclarer parent-enfant cyclique | Refusé par contrainte transactionnelle |
| FAM-06 | RC A | Fusionner deux personnes | Refusé ; réservé au processus audité |
| FAM-07 | Parent déclaré | Consulter un dossier de mineur | Pas d'accès automatique ; appliquer seulement une autorisation vérifiée |
| FAM-08 | Toute personne | Modifier relation vérifiée sans motif | Refusé ou soumis à correction auditée |

## 5. Matrice de tests — suivi pastoral

Tous les tests doivent confirmer absence de fuite par SELECT direct, REST, RPC, vues, exports, recherche, logs et messages d'erreur.

| Test | Acteur | Action | Résultat attendu |
|---|---|---|---|
| PST-01 | RC de la communauté | Lire une note pastorale | Refusé |
| PST-02 | District admin | Lire une note sans autorisation nominative | Refusé |
| PST-03 | RD/SRD/C.O | Lire une note sans habilitation explicite | Refusé |
| PST-04 | Commission | Lire une note | Refusé |
| PST-05 | Auteur habilité | Lire son dossier autorisé | Autorisé, événement d'audit enregistré |
| PST-06 | Auteur habilité | Exporter une note | Refusé par défaut ; approbation explicite et audit nécessaires |
| PST-07 | Utilisateur révoqué | Réutiliser un JWT/session | Refusé selon le mécanisme de révocation retenu |
| PST-08 | Toute fonction | Appeler SECURITY DEFINER sans contrôle d'acteur | Refusé |
| PST-09 | Toute vue | Lire via vue SQL | Même filtrage que la table source, `security_invoker` ou accès non exposé |
| PST-10 | Logs/notifications | Chercher contenu sensible | Aucun contenu de note dans les journaux ou notifications |

## 6. Matrice de tests — offrandes

| Test | Acteur | Action | Résultat attendu |
|---|---|---|---|
| OFF-01 | RC A | Créer une déclaration pour A | Autorisé selon rôle final |
| OFF-02 | RC A | Lire/modifier déclaration B | Refusé |
| OFF-03 | RC A | Modifier une déclaration validée | Refusé ; correction liée requise |
| OFF-04 | Validateur habilité | Valider une déclaration | Autorisé avec acteur/date |
| OFF-05 | Toute personne | Additionner CDF et USD comme une seule devise | Refusé dans le modèle/reporting |
| OFF-06 | Toute personne | Déclarer montant négatif | Refusé par contrainte |
| OFF-07 | RC A | Changer community_id à l'UPDATE | Refusé |
| OFF-08 | Export | Voir une déclaration d'une autre communauté | Refusé selon périmètre |

## 7. Cloisonnement EG2026 / Tala-Tala

| Test | Acteur | Action | Résultat attendu |
|---|---|---|---|
| ISO-01 | EG26 admin | SELECT/REST/RPC sur tables Tala-Tala | Refusé |
| ISO-02 | EG26 standard | SELECT/REST/RPC sur tables Tala-Tala | Refusé |
| ISO-03 | Tala-Tala admin | SELECT/REST/RPC sur tables EG2026 | Refusé |
| ISO-04 | EG26 user | Appeler une fonction `SECURITY DEFINER` Tala-Tala | Refusé |
| ISO-05 | Tala-Tala user | Appeler une fonction `SECURITY DEFINER` EG2026 | Refusé |
| ISO-06 | Tous | Inspecter vues, fonctions, storage et exports croisés | Aucun accès transversal non autorisé |

Ces tests sont un bloqueur avant toute nouvelle donnée personnelle dans ce projet partagé.

## 8. Non-régression V16

Sur copie isolée de la base, rejouer les tests existants et vérifier :
- création et enregistrement de brouillons ;
- transitions de soumission, contrôle, validation et correction ;
- verrouillage des rapports validés ;
- lien entre correction et rapport source ;
- un officiant principal et maximum cinq assistants ;
- cohérence des actes religieux liés ;
- agrégats et statistiques, avec CDF et USD séparés ;
- accès de chaque rôle V16 aux rapports de sa communauté ;
- absence d'accès intercommunautaire pour les rôles communautaires ;
- fonctionnement des reçus/exports et des rapports historiques.

Aucun test ne doit réinitialiser ou écraser la base active.

## 9. Fonctions privilégiées et Edge Functions

Pour chaque fonction `SECURITY DEFINER` :
- inventorier signature, propriétaire, `search_path`, privilèges EXECUTE, objets appelés ;
- vérifier qualification complète des objets et absence d'injection SQL dynamique ;
- vérifier `auth.uid()`, statut actif, rôle et portée communautaire à l'intérieur de la fonction ;
- appeler avec anon, authenticated sans profil, rôle communautaire A, rôle B, commission, district et compte EG2026 ;
- tester paramètres NULL, IDs d'une autre communauté, UUID inexistant et charge malformée ;
- vérifier que la fonction ne retourne pas de données sensibles dans erreurs ;
- n'accorder EXECUTE qu'aux rôles indispensables.

Pour chaque Edge Function :
- JWT invalide/absent ;
- utilisateur authentifié mais mauvais rôle ;
- origine CORS autorisée et non autorisée ;
- abus de fréquence ;
- erreurs et journaux sans secret ni données personnelles ;
- comportement en cas d'échec partiel et rollback ;
- vérification de la révocation de session.

## 10. Storage et pièces justificatives

Avant activation :
- bucket privé uniquement ;
- pas de lecture publique ;
- chemins non prévisibles et non basés uniquement sur un nom ;
- règles RLS Storage qui vérifient l'acteur, la ressource et le périmètre ;
- URL signée courte durée ;
- test d'accès après expiration et révocation ;
- taille, type MIME et validation du contenu ;
- antivirus/inspection si le service est disponible ;
- audit des téléchargements et exports sensibles ;
- tests d'énumération de fichiers et traversée de chemin.

## 11. Conditions de sortie

Aucune migration V17 ne peut être appliquée tant que :
- ISO-01 à ISO-06 ne passent pas sur un environnement de test ;
- PPL-01 à PPL-12 et FAM-01 à FAM-08 ne passent pas ;
- PST-01 à PST-10 ne passent pas avant activation du suivi pastoral ;
- OFF-01 à OFF-08 passent avant activation des offrandes ;
- les tests de non-régression V16 passent ;
- les advisors Supabase sont revus sans problème critique ou avertissement inexpliqué ;
- une sauvegarde restaurable a été testée ;
- un plan de rollback a été approuvé ;
- les permissions organisationnelles sont confirmées ;
- le responsable de traitement et les durées de conservation sont désignés.

**Ce document décrit des tests à exécuter. Il ne prétend pas que ces tests ont déjà été passés.**
