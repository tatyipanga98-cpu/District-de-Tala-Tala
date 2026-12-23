# V17 — Audit des conditions de cohabitation et de bascule

Date : 23 décembre 2026  
Branche de travail : `v17/cohabitation-supabase-free`  
Statut : **cohabitation conçue ; tests applicatifs/RLS non encore exécutés ; aucune bascule autorisée**.

## 1. Décision actualisée

La contrainte du forfait Supabase Free exclut la création d'un nouveau projet dans le cadre de ce chantier. La décision est de faire cohabiter V16, EG2026 et V17 dans le projet existant `kpdyowuhxekajsbnormp`, avec des frontières logiques strictes.

Le document de référence est désormais `DECISION-COHABITATION-SUPABASE-FREE.md`. Les recommandations antérieures imposant un nouveau projet sont remplacées pour ce chantier par cette décision.

## 2. État vérifié en lecture seule

- Projet Supabase actif : `kpdyowuhxekajsbnormp`.
- V16 et EG2026 sont présents dans le même projet.
- Les tables historiques clés `profiles`, `reports`, `communities`, `eg26_profiles`, `eg2026_members` et `eg2026_workspace` sont présentes.
- Contrôle SQL du 23 décembre 2026 : zéro table publique `v17_*`, zéro fonction publique `v17_*), aucun bucket `v17-private-files`.
- Aucun objet V17 n'a été créé dans la base active.
- Six fonctions `SECURITY DEFINER` sont signalées comme exécutables par authenticated. Elles sont préexistantes et ne doivent pas être modifiées en bloc.
- La protection contre les mots de passe compromis est signalée désactivée.
- Les Edge Functions `admin-create-user` et `swift-api` sont actives et restent hors périmètre V17.

## 3. Architecture documentée

- Tables dédiées préfixées `v17_`.
- Attribution des rôles et mandats V17 indépendante des profils V16/EG2026.
- Référence aux UUID des huit communautés existantes, sans modifier le référentiel.
- RLS sur chaque table V17 exposée.
- Aucun rôle historique converti automatiquement en rôle V17.
- Aucun accès implicite pour RD, SRD, C.O, RC, commission ou administrateur technique.
- Notes pastorales exclues du premier lot.
- Bucket privé `v17-private-files`, à créer et tester ultérieurement.
- Aucun changement de fonction, policy, trigger, bucket ou table historique.

## 4. Livrables de conception sur cette branche

- `DECISION-COHABITATION-SUPABASE-FREE.md`
- `COHABITATION-SQL-PROPOSITION-NON-EXECUTABLE.sql`
- `TESTS-COHABITATION-SUPABASE.md`

Le SQL est une proposition, pas une migration prête à exécuter en production. Il doit être testé sur une instance locale Supabase avant toute application à la base active.

## 5. Tests et limites

Réalisé :
- inventaire Supabase en lecture seule des tables, migrations, alertes et Edge Functions ;
- vérification SQL en lecture seule de l'absence d'objets V17 actifs et de la présence des principales tables historiques ;
- revue de l'architecture, des rôles et des risques RLS.

Non réalisé :
- exécution de la migration sur une base locale PostgreSQL/Supabase ;
- tests RLS authentifiés avec deux RC fictifs ;
- tests REST/RPC et Storage ;
- tests de non-régression V16 et EG2026 ;
- rapport Advisors après ajout V17 ;
- déploiement et bascule applicative.

**La cohabitation est conçue et son état initial contrôlé en lecture seule. Elle n'est pas encore déclarée testée ni mise en production.**

## 6. Conditions obligatoires avant bascule

1. Exécuter la migration sur une base locale et vérifier le diff SQL.
2. Corriger les éventuels défauts et automatiser les tests RLS.
3. Tester les refus d'accès des comptes V16 seuls, EG2026 seuls et sans rôle V17.
4. Tester les accès positifs et négatifs entre deux communautés.
5. Tester Storage privé, fonctions, exports et absence de fuite par vues/API.
6. Exécuter les scénarios de non-régression V16 et EG2026.
7. Obtenir un snapshot exploitable et tester un rollback limité aux objets V17.
8. Vérifier les Supabase Advisors.
9. Valider les habilitations nominatives avant attribution des rôles réels.
10. Ouvrir une PR et basculer seulement après recette.

## 7. État de production

- `main` : inchangée.
- Archive V16 : conservée sur `archive/v16-2026-12-23`.
- Supabase actif : aucune modification V17.
- Données V16/EG2026 : aucune suppression, copie ou modification par ce chantier.
- Déploiement : aucun.
