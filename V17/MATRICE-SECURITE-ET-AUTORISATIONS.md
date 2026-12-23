# V17 — Matrice de sécurité et modèle d'autorisation

Date : 23 décembre 2026  
Branche : `v17/cohabitation-supabase-free`  
Statut : spécification conservatrice ; aucune autorisation réelle attribuée.

## 1. Décision d'architecture applicable

Compte tenu de la contrainte du forfait Supabase Free, V17 est conçue pour cohabiter avec V16 et EG2026 dans le projet existant. Il s'agit d'une isolation logique, pas physique. Cette décision n'autorise aucune modification des objets historiques.

La séparation physique reste préférable pour les données familiales, pastorales et sociales. En cohabitation, ces domaines sensibles restent exclus du premier lot jusqu'à une revue de sécurité complète et une validation opérationnelle.

Invariants :
- objets V16 et EG2026 intacts : tables, policies, fonctions, triggers, Edge Functions, buckets, utilisateurs et paramètres Auth ;
- rôles V17 indépendants des profils V16 et EG2026 ;
- toutes les nouvelles tables portent le préfixe `v17_`, RLS activée et forcée ;
- aucun secret/service_role dans le navigateur ;
- aucun compte ou rôle attribué automatiquement ;
- aucune migration appliquée à la base active à ce stade.

## 2. Matrice conservatrice

| Domaine | RC de sa communauté | Commission | RD / SRD / C.O | Admin technique |
|---|---|---|---|---|
| Répertoire administratif | Lecture/création/modification dans son périmètre après mandat V17 | Aucun droit global | Agrégats seulement tant que les droits détaillés ne sont pas validés | Support technique, sans accès métier implicite |
| Coordonnées privées | Champs strictement nécessaires, à valider | Refus | Refus par défaut | Refus |
| Foyers et relations | Hors premier lot | Refus | Refus | Refus |
| Étapes sacramentelles | Hors premier lot | Refus | Refus | Refus |
| Notes pastorales | Hors premier lot | Refus | Aucun accès automatique | Aucun accès au contenu |
| Offrandes | Hors premier lot technique initial | Aucun droit | Aucun droit avant matrice validée | Support sans modification métier |
| Rapports de commission | Aucun droit par défaut | Rapports de sa commission | Destinataires directs RD, SRD et C.O ; droits à valider | Support |
| Journal d'audit | Aucun | Aucun | Auditeurs nominativement autorisés | Accès opérationnel minimal et audité |

RD, SRD et C.O sont des fonctions distinctes. Cette matrice ne leur attribue pas des droits identiques et n'invente aucune hiérarchie entre elles.

## 3. Règles RLS obligatoires

1. Deny by default : un compte Auth sans mandat V17 ne lit ni n'écrit aucune donnée V17.
2. Les rôles et affectations sont enregistrés dans des tables V17 dédiées ; jamais déduits de `user_metadata`, d'un e-mail ou d'un profil historique.
3. Le périmètre communautaire est calculé côté base à partir d'une affectation active, jamais à partir d'une valeur client non vérifiée.
4. Les opérations UPDATE contrôlent le périmètre dans `USING` et `WITH CHECK`.
5. Les tables de mandats ne sont pas modifiables par les utilisateurs ordinaires ; l'attribution relève d'une procédure d'administration contrôlée.
6. Les jointures ne doivent pas élargir le périmètre communautaire.
7. Les fonctions privilégiées doivent être auditées individuellement, avec `search_path` contrôlé et EXECUTE minimal.
8. Les exports constituent une permission distincte et sont journalisés.
9. Les montants CDF et USD ne sont jamais additionnés.
10. Aucun administrateur technique ne reçoit automatiquement de droits pastoraux ou financiers.

## 4. Tests négatifs obligatoires

- compte Auth sans rôle V17 : aucune lecture/écriture ;
- RC de communauté A : aucune lecture/écriture sur communauté B ;
- compte V16 seul : aucun accès V17 ;
- compte EG2026 seul : aucun accès V17 ;
- RC : impossibilité de s'attribuer un rôle ou une autre communauté ;
- utilisateur autorisé : impossibilité de modifier `community_id`, `created_by` ou l'identité d'une fiche ;
- accès direct PostgREST : mêmes refus que l'interface ;
- Storage : aucun accès anonyme et aucun accès intercommunautaire ;
- tests de non-régression V16 et EG2026.

## 5. Conditions de feu vert

- [ ] Migration exécutée et testée sur une base locale/isolée.
- [ ] Tests RLS positifs et négatifs exécutés avec JWT de test.
- [ ] Attribution et révocation des mandats vérifiées.
- [ ] Storage privé et politiques testés.
- [ ] Sauvegarde/restauration vérifiée.
- [ ] Revue des advisors Supabase et journaux terminée.
- [ ] Non-régression V16/EG2026 validée.
- [ ] Validation explicite avant migration de production.

Tant que ces conditions ne sont pas remplies, V17 reste en préproduction et aucune donnée réelle ne doit être saisie.
