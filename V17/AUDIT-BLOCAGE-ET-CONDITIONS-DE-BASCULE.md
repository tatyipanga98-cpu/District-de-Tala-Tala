# V17 — Audit de blocage avant réalisation et bascule

Date : 23 décembre 2026  
Branche : `v17/fondations-dossiers`  
Statut : **bascule interdite à ce stade — dépendances externes et décisions d'habilitation manquantes**

## 1. Vérifications réalisées

- Le dépôt GitHub est accessible et la branche `v17/fondations-dossiers` contient le prototype et les documents de conception.
- La branche d'archive V16 `archive/v16-2026-12-23` est conservée séparément.
- La branche de production reste `main`; aucune modification de production ni aucun déploiement n'a été effectué.
- Le projet Supabase actif actuellement référencé par V16 est `kpdyowuhxekajsbnormp`.
- L'inventaire Supabase confirme la présence simultanée d'objets V16 (communautés, profils, rapports, officiants, contrôles, validations, journaux) et d'objets EG2026 (`eg26_profiles`, `eg2026_members`, `eg2026_workspace`, activités, documents, ateliers, etc.).
- Le référentiel contient les huit communautés attendues : Makambo 1, Makambo 2, Révélation, Règne, Source de vie, Tala-Tala 1, Tala-Tala 2 et Temps.
- Les rôles V16 observés dans `public.profiles` sont des rôles techniques historiques (`community_clerk`, `commission`, `district_admin`, etc.). Ils ne permettent pas de déduire les autorisations V17 des fonctions RD, SRD et C.O.
- Les politiques existantes montrent que V16 accorde déjà des accès de lecture plus larges à certains rôles historiques. Elles ne doivent pas être réutilisées telles quelles pour les nouveaux dossiers V17.
- Les contrôles Supabase signalent notamment la protection contre les mots de passe compromis désactivée et six fonctions `SECURITY DEFINER` exécutables par `authenticated`. Ces fonctions doivent être auditées individuellement; aucune révocation globale n'a été faite car elles peuvent être nécessaires à V16 ou EG2026.

## 2. Pourquoi le développement connecté ne peut pas commencer sur la base actuelle

La V17 prévoit des dossiers individuels, familiaux, sacramentels, pastoraux et sociaux. Le projet Supabase actif est une base partagée V16/EG2026. Ajouter ces dossiers à cette base créerait une nouvelle dépendance à un environnement déjà partagé et dont les fonctions et politiques servent deux applications distinctes.

Le document `AUTHENTIFICATION-ET-ACCES-SECURISE.md` impose donc un projet Supabase dédié à V17. Aucun projet dédié actif et approuvé n'a été identifié dans l'inventaire actuel. Les projets inactifs existants ne sont pas réaffectés sans décision explicite.

## 3. Décisions et dépendances bloquantes

1. **Environnement V17 isolé :** choisir ou autoriser la création d'un projet Supabase exclusivement V17. Si un coût est proposé, celui-ci doit être présenté et accepté avant création.
2. **Habilitations nominatives :** valider les droits respectifs du RD, SRD, C.O, des RC, responsables de commissions et administrateurs techniques, notamment sur les dossiers individuels, les sacrements, les familles, les notes pastorales, les dossiers sociaux, les offrandes et les exports.
3. **Comptes et MFA :** désigner les comptes nominatifs, les responsables de gestion des comptes et les personnes soumises au MFA obligatoire.
4. **Déploiement :** confirmer l'environnement de publication V17 (hébergement et domaine) avant de configurer les secrets et les URL Auth.

Ces décisions ne peuvent pas être inventées par le développeur : elles déterminent qui pourra consulter des données personnelles et confidentielles.

## 4. Actions de sécurité volontairement non exécutées

- Aucune migration SQL V17 exécutée sur `kpdyowuhxekajsbnormp`.
- Aucune table V16 ou EG2026 supprimée, renommée ou modifiée.
- Aucune fonction Edge existante remplacée.
- Aucune clé secrète/service_role lue, copiée ou exposée.
- Aucune donnée V16/EG2026 copiée dans la V17.
- Aucun rôle RD/SRD/C.O attribué par déduction.
- Aucun déploiement ni changement de branche par défaut.

## 5. Conditions de reprise et d'acceptation

Dès que l'environnement isolé et les habilitations sont validés :

1. provisionner et auditer le projet Supabase V17 ;
2. créer les tables V17 avec RLS restrictive, tests positifs et négatifs entre communautés ;
3. mettre en place Auth SSR, MFA, révocation et journaux ;
4. implémenter les parcours métier par domaine et les tests de non-régression V16 ;
5. tester Storage privé, exports et restauration ;
6. exécuter une recette complète sur préproduction ;
7. ouvrir une PR de bascule, examiner le diff et les contrôles CI ;
8. basculer seulement après validation explicite et avec procédure de retour arrière testée.

**Conclusion :** V16 reste la version de référence et son archive est préservée. Le prototype V17 n'est pas une application opérationnelle. La bascule ne peut pas être déclarée terminée tant que les conditions ci-dessus ne sont pas remplies.
