# V17 — Plan d'exécution, recette et critères d'acceptation

Date : 23 décembre 2026  
Branche : `v17/fondations-dossiers`  
Statut : plan de travail — aucune modification de production.

## Étape 1 — Séparer et sécuriser les fondations
**Livrables :** projet Supabase V17 isolé, configuration Data API, Auth, environnements, secrets et sauvegarde restaurable.

Critères :
- le projet cible ne contient pas les tables ou identités métier EG2026 ;
- les schémas exposés sont documentés et limités ;
- aucun secret serveur n'est présent dans le client ;
- les comptes de test sont distincts et identifiables ;
- sauvegarde et restauration testées avant toute donnée réelle.

Blocage : création d'un nouveau projet, facturation éventuelle, migration ou transfert de données nécessitent validation explicite.

## Étape 2 — Construire le répertoire et les familles
**Livrables :** fiches individuelles, statut de vérification, historique de communauté, foyers, relations déclarées, contrôles anti-doublons.

Critères fonctionnels :
- création d'un fidèle avec identité minimale ;
- homonymes et numéros partagés acceptés ;
- date de naissance facultative ;
- transfert de communauté historisé sans écraser l'historique ;
- famille pouvant regrouper des personnes de communautés différentes ;
- relation familiale explicitement déclarée et vérifiable ;
- fusion de doublons jamais automatique et toujours auditée.

Critères sécurité :
- RC A ne lit ni ne modifie aucune fiche de la communauté B ;
- un membre d'une famille ne peut pas ouvrir automatiquement le dossier d'un autre membre ;
- changement de communauté non autorisé refusé par la base ;
- une requête multi-communauté ne divulgue pas les données privées des autres personnes.

## Étape 3 — Ajouter les modules métiers et la gouvernance
**Livrables :** étapes administratives/sacramentelles avec visibilité séparée, offrandes uniquement, mandats RD/SRD/C.O/RC, rapports des commissions.

Critères :
- aucun champ sacramentel sensible n'est exposé par défaut dans le répertoire ;
- le module financier ne contient que les offrandes ;
- CDF et USD ne sont jamais additionnés ni convertis automatiquement ;
- chaque correction d'offrande conserve auteur, motif et historique ;
- les responsables de commission transmettent directement aux autorités de district prévues, sans ajouter le RC par défaut ;
- aucun rôle technique n'est attribué automatiquement à partir d'une fonction organisationnelle.

## Étape 4 — Suivi pastoral, activé en dernier
**Livrables :** dossiers pastoraux minimaux, autorisations nominatives temporaires, accès serveur contrôlé, audit append-only.

Critères :
- utilisateur non autorisé : zéro contenu retourné ;
- autorisation expirée : accès refusé ;
- accès, export et modification journalisés ;
- aucun contenu pastoral dans logs, notifications, analytics ou cache hors ligne ;
- rectification et clôture possibles selon une politique de conservation approuvée.

## Batterie de tests de sécurité obligatoire

| Test | Résultat attendu |
|---|---|
| RC A lit une fiche de A | Autorisé selon les champs validés |
| RC A lit une fiche de B | Refus / aucune ligne |
| RC A déplace une fiche de A vers B | Refus |
| RC A lit une famille avec un membre de B | Données de B masquées ou requête refusée |
| Fidèle A consulte le dossier de son conjoint | Refus sans délégation explicite |
| Commission consulte le répertoire complet | Refus |
| RD consulte une note pastorale sans autorisation nominative | Refus |
| Autorisation pastorale expirée | Refus |
| Compte EG2026 tente une lecture V17 | Refus |
| Compte V17 tente une lecture EG2026 | Refus |
| Utilisateur non authentifié appelle le Data API | Refus |
| Export non autorisé ou hors périmètre | Refus et événement d'audit |
| Montants CDF et USD sont agrégés ensemble | Test doit échouer |
| Suppression d'une personne liée à un historique | Refus ; archivage privilégié |

## Ordre de recette

1. Tests unitaires des contraintes et transactions.
2. Tests RLS avec plusieurs JWT de test et communautés.
3. Tests négatifs d'isolation entre applications.
4. Tests de parcours métier et d'interface mobile.
5. Tests de restauration et de reprise.
6. Tests de non-régression V16 si une interconnexion subsiste.
7. Revue humaine des permissions et procès-verbal de validation.

## Règle de livraison

Aucun déploiement production tant que tous les tests négatifs ne sont pas réussis, que les rôles RD/SRD/C.O/RC ne sont pas formellement définis et que le plan de restauration n'est pas validé. Les données réelles ne sont introduites qu'après recette et autorisation explicite.
