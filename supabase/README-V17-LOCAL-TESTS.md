# V17 — Exécution locale des tests

Cette migration est un lot additif candidat. Elle ne doit pas être appliquée au projet Supabase de production tant que les tests et la recette ne sont pas acceptés.

## Prérequis

- Docker Desktop / Docker Engine.
- Supabase CLI.
- PostgreSQL local fourni par Supabase CLI.
- Une base locale initialisée avec le schéma V16 minimal, dont `public.communities(id)`.
- Données de test fictives exclusivement.

## Séquence attendue

1. Initialiser le projet local Supabase selon la configuration du dépôt.
2. Restaurer ou créer le schéma minimal de test comprenant `auth.users` et `public.communities`.
3. Insérer les huit communautés de test (IDs synthétiques, sans données de personnes réelles).
4. Appliquer les migrations locales.
5. Exécuter `supabase test db`.
6. Ajouter les tests d'intégration HTTP/PostgREST avec des JWT de test distincts pour RC-A, RC-B, V16-only, EG2026-only et utilisateur sans rôle.
7. Comparer les inventaires SQL avant/après : aucune table, fonction, policy, trigger, grant, bucket ou Edge Function historique ne doit changer.

## Limites du lot

Ce premier lot ne livre que le registre d'attribution V17 et un répertoire administratif minimal. Il n'active ni dossiers familiaux, ni actes sacramentels, ni offrandes, ni commissions, ni notes pastorales, ni Storage. Ces modules ne doivent pas être exposés avant leurs propres modèles et tests.

Les rôles sont attribués uniquement par un processus administratif de confiance, jamais par l'utilisateur connecté. Aucun rôle n'est préattribué. Les comptes V16 et EG2026 ne reçoivent donc aucun droit V17 par défaut.

## Résultat

Le test structurel pgtap couvre les objets et privilèges de base. Il ne remplace pas les tests RLS négatifs via API et JWT. Aucun test n'est déclaré réussi tant que le rapport réel n'est pas joint à la PR.
