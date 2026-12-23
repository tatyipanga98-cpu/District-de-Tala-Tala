# V17 — Prototype et écrans opérationnels partiels

Ce dossier est une livraison de transition isolée de V16. Il ne constitue pas encore une application complète prête pour la production.

## Écrans présents

| Fichier | État constaté dans le code | Limite |
|---|---|---|
| `index.html` / `app.js` | Prototype visuel navigable : accueil, communautés, fidèles, familles, activités, offrandes, commissions | Les chiffres et cartes sont des données de démonstration. Aucun module métier n'est relié à Supabase depuis cet écran. |
| `admin.html` / `admin.js` | Console d'accès connectée à Auth et à l'Edge Function `v17-provision-role` | À tester avec des comptes réels et à rapprocher de la matrice des rôles. Les permissions techniques ne sont pas des nominations organisationnelles. |
| `annuaire.html` / `operation.js` | Connexion, lecture, création, modification et archivage logique de fiches dans `v17_people`, filtrées par communauté | Dépend de la présence réelle des tables, colonnes et politiques RLS. Les tests d'isolation avec plusieurs comptes ne sont pas encore documentés comme réussis. |
| `commission.html` / `commission.js` | Lecture des commissions et rapports, création de brouillons et soumission | Le périmètre des rapports dépend entièrement de RLS. Les destinataires, accusés de réception et cycle de validation ne sont pas encore démontrés dans l'interface. |
| `connexion.html` | Écran de connexion de présentation | Ne crée pas de session et n'est pas un parcours d'authentification. |

## Démarrer l'aperçu statique

Depuis ce dossier :

```bash
python -m http.server 8000
```

Ouvrir ensuite `http://localhost:8000`.

La page d'accueil statique peut être consultée sans configuration. Les pages connectées nécessitent une configuration publique Supabase valide dans le fichier de configuration à la racine et un schéma V17 compatible.

## Sécurité et données

- Ne jamais placer une clé `service_role`, un secret ou un jeton d'administration dans le navigateur.
- La clé Supabase publique/anon n'est pas un mécanisme d'autorisation : RLS et les contrôles côté serveur doivent faire respecter chaque droit.
- Les fonctions sensibles doivent vérifier la session et le rôle en base, et journaliser les opérations.
- Ne jamais assimiler un rôle technique à une nomination : RD, SRD, C.O, RC et responsables de commissions sont des fonctions organisationnelles distinctes.
- Les rapports des commissions doivent être adressés directement aux autorités du district selon la règle métier confirmée.
- Ne pas utiliser de données fictives dans un environnement présenté comme réel.
- Ne pas ajouter de stockage de données pastorales ou familiales sensibles avant validation de la finalité, du modèle et des droits.
- Ne jamais supprimer ou réinitialiser des tables existantes. Le projet Supabase est partagé avec EG2026 : toute migration doit être additive, ciblée V17 et précédée d'une vérification de compatibilité.

## État fonctionnel à ne pas surévaluer

Les pages connectées sont des intégrations partielles. Leur présence dans le dépôt ne prouve ni que les tables sont déployées dans le projet Supabase courant, ni que les politiques RLS ont été testées, ni que le parcours complet fonctionne en production.

Les modules Familles, Activités, Offrandes, Secrétariat et Archives ne doivent pas être annoncés comme opérationnels sur la seule base des écrans de présentation de `index.html`.

Avant toute mise en production, exécuter et consigner :
1. vérification du schéma réel et de l'historique des migrations ;
2. tests Auth avec chaque rôle ;
3. tests RLS positifs et négatifs entre communautés et entre applications ;
4. tests d'écriture, d'archivage et de journalisation ;
5. tests de soumission et de lecture des rapports de commission ;
6. vérifications mobile, accessibilité, liens et erreurs réseau ;
7. validation de la sauvegarde et du retour arrière ;
8. recette métier et accord explicite avant bascule.

## Direction d'interface

Palette bleu nuit / or, surfaces claires, typographies Manrope et DM Sans, densité modérée et adaptation mobile. V16 reste l'entrée de production tant que la recette V17 n'est pas validée.
