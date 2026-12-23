# V17 — Protocole de test de cohabitation V16 / V17 / EG2026

Date : 23 décembre 2026  
Branche : `v17/cohabitation-supabase-free`  
Statut : scénarios préparés ; exécution sur base locale/isolée encore requise.

## 1. Objectif

Démontrer que l'ajout des objets V17 n'altère pas V16 et EG2026 et qu'aucune identité d'une application ne reçoit implicitement des droits dans une autre.

## 2. Comptes de test (fictifs uniquement)

Créer des identités Auth temporaires :
- RC-A avec rôle/mandat V17 de la communauté A ;
- RC-B avec rôle/mandat V17 de la communauté B ;
- compte V16 seul, sans attribution V17 ;
- compte EG2026 seul, sans attribution V17 ;
- compte Auth sans profil métier ;
- utilisateur anonyme.

Ne pas utiliser les vrais comptes des responsables pour les tests.

## 3. Tests d'isolation V17

| ID | Action | Résultat exigé |
|---|---|---|
| V17-ISO-01 | Auth sans ligne `v17_user_roles` : SELECT `v17_people` | 0 ligne |
| V17-ISO-02 | Compte V16 seul : SELECT `v17_people` | 0 ligne |
| V17-ISO-03 | Compte EG2026 seul : SELECT `v17_people` | 0 ligne |
| V17-ISO-04 | RC-A lit une fiche de A | Autorisé |
| V17-ISO-05 | RC-A lit directement une fiche de B par UUID | 0 ligne |
| V17-ISO-06 | RC-A tente INSERT pour B | Refusé |
| V17-ISO-07 | RC-A tente UPDATE pour changer A.community_id vers B | Refusé |
| V17-ISO-08 | RC-A tente DELETE | Refusé |
| V17-ISO-09 | Anon appelle REST V17 | Refusé |
| V17-ISO-10 | RC-A modifie ses propres rôles/affectations | Refusé |
| V17-ISO-11 | RD/SRD/C.O sans mandat validé lisent les fiches | 0 ligne |
| V17-ISO-12 | Commission sans mandat V17 lit le répertoire | 0 ligne |

## 4. Tests de non-régression

Avant/après migration, comparer :
- liste des tables, vues, fonctions, triggers, policies et grants historiques ;
- nombre de lignes par table V16 et EG2026 ;
- signatures et propriétaires des fonctions ;
- définitions de toutes les policies existantes ;
- état et version des Edge Functions ;
- buckets, visibilité et policies Storage ;
- connexion et scénarios de bout en bout V16 ;
- connexion et scénarios de bout en bout EG2026.

Tout changement non V17 dans cet inventaire est un échec bloquant.

## 5. Tests des fonctions et vues

- Aucune fonction V17 ne doit partager un nom avec une fonction existante.
- Aucune fonction V16/EG2026 ne doit être modifiée par le lot V17.
- Aucune vue V17 exposée ne doit contourner RLS ; employer `security_invoker` quand disponible, sinon ne pas exposer la vue.
- Pas de `SECURITY DEFINER` dans le premier lot, sauf justification formelle et revue indépendante.
- Les fonctions de l'application V17 doivent vérifier le rôle, l'affectation et l'identifiant de ressource côté serveur.

## 6. Storage

- Bucket `v17-private-files` privé.
- Aucune lecture anonyme.
- RC-A ne télécharge pas un objet du chemin de B, même en connaissant son nom.
- Pas d'URL signée réutilisable après expiration.
- Aucune policy générique sur `storage.objects` qui ouvre les buckets V16 ou EG2026.
- Upload, remplacement, téléchargement et suppression testés séparément.

## 7. Seuils d'acceptation

La cohabitation n'est acceptée que si :
1. tous les tests ISO passent ;
2. les tests de non-régression V16 et EG2026 passent ;
3. aucun grant/policy historique n'a changé ;
4. les advisors ne signalent aucune nouvelle alerte critique ;
5. l'accès aux dossiers pastoraux reste absent ;
6. le rollback V17 a été testé sur une copie ;
7. un snapshot exploitable est disponible.

Une simple compilation ou un test d'écran ne vaut pas preuve RLS.

## 8. Résultat d'exécution

À remplir uniquement après exécution réelle :
- Environnement :
- Version Postgres :
- Date :
- Tests réussis / total :
- Échecs :
- Différence inventaire avant/après :
- Rapport advisors :
- Validation V16 :
- Validation EG2026 :
- Décision : accepté / refusé.

Aucun résultat n'est présumé dans ce document.
