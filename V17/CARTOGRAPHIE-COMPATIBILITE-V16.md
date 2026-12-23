# V17 — Cartographie de compatibilité V16 et stratégie de conservation

Date : 23 décembre 2026  
Statut : analyse de conception basée sur l'inventaire du dépôt et l'audit Supabase ; à compléter par les tests sur environnement restauré.

## 1. Règle de conservation

La V16 reste le référentiel des rapports de services divins jusqu'à ce que la V17 démontre une compatibilité complète. Les tables historiques ne sont ni renommées, ni supprimées, ni réinterprétées dans le cadre du chantier de conception.

## 2. Cartographie applicative observée

| Composant V16 | Responsabilité constatée | Traitement V17 |
|---|---|---|
| `config.js` | URL et clé publique Supabase | Adapter uniquement dans branche de bascule approuvée |
| `js/api.js` | Auth, PostgREST, RPC, Edge Function | Centraliser les contrats et éviter toute clé secrète côté client |
| `js/app.js` | Écrans et orchestration | Conserver les parcours rapports ; ajouter de nouveaux espaces isolés |
| `js/data.js` | Synchronisation, cache et file d'attente | Ne pas étendre aux dossiers sensibles sans étude dédiée |
| `js/store.js` | IndexedDB | Purge et séparation de données à vérifier avant ajout |
| `js/stats.js` | Calculs statistiques | Référence de non-régression pour chiffres existants |
| `js/pdf.js` | Exports PDF | Vérifier les sorties identiques avant toute évolution |
| `js/schedule.js` | Règles de service divin | Conserver les règles métier actuelles |
| `js/signature.js` | Signature | Préserver la validation et les preuves associées |
| `supabase/functions/swift-api` | Opérations administratives | Revoir CORS, contrôle d'accès et journalisation avant réutilisation |
| `migrations/` | Historique SQL V16 | Ne jamais rejouer les migrations historiques en bloc |

## 3. Objets V16 à préserver

Les tables observées incluent notamment :
- `communities`, `profiles`, `activity_types` ;
- `reports`, `report_officiants`, `religious_acts` ;
- `report_controls`, `report_validations` ;
- `audit_log`, `admin_audit_log`, `api_operations`.

Les noms et relations doivent être confirmés par export réel du schéma source au moment de la migration. Cette liste n'est pas un dump de schéma.

## 4. Tests de non-régression V16

Pour un jeu de données de référence restauré, enregistrer les résultats suivants avant puis après chaque changement :
1. authentification, expiration et renouvellement de session ;
2. chargement des communautés et référentiels ;
3. création et reprise d'un brouillon ;
4. transmission et transitions de contrôle ;
5. validation et verrouillage d'un rapport validé ;
6. correction liée et remplacement statistique selon les règles actuelles ;
7. officiant principal et limite d'assistants ;
8. calculs de statistiques et filtres ;
9. exports PDF et CSV ;
10. synchronisation et idempotence après coupure réseau ;
11. journalisation des opérations administratives.

Les comparaisons doivent inclure le nombre de lignes, les statuts, les identifiants, les montants par devise et des empreintes de sorties d'export. Les données nominatives ne doivent pas être recopiées dans le rapport de test.

## 5. Migration éventuelle — méthode de correspondance

| Source V16 | Destination V17 | Règle |
|---|---|---|
| `communities.id` | référentiel de communautés | Conserver les UUID si le projet cible est neuf et le transfert validé |
| `profiles.id` | comptes Auth / mandats | Rapprochement nominatif vérifié ; ne pas supposer que les UUID Auth existent dans le nouveau projet |
| `profiles.community_id` | rattachement des mandats / personnes | Contrôle manuel des rôles et rattachements ; ne pas confondre profil de connexion et dossier de fidèle |
| `reports` et tables liées | domaine historique des services divins | Copie fidèle, mêmes identifiants, statuts et liens de correction |
| `audit_log` / `admin_audit_log` | audit historique | Préserver la traçabilité et distinguer audit ancien des événements V17 |
| Offrandes de rapports historiques | historique de référence | Ne pas transformer automatiquement en déclarations V17 ; réconciliation et validation métier nécessaires |

## 6. Contrôles de rapprochement

- comparer le nombre de lignes source/cible par table ;
- vérifier les clés étrangères et les références orphelines ;
- comparer les distributions par statut ;
- comparer les montants CDF et USD séparément ;
- vérifier les rapports corrigés et leurs liens ;
- comparer les résultats des fonctions statistiques ;
- tester des exports PDF/CSV sur les mêmes filtres ;
- tester les accès avec des comptes de communautés différentes ;
- documenter chaque écart et obtenir approbation avant bascule.

## 7. Risques et limites

- Le dépôt ne constitue pas à lui seul une preuve de l'état réel de production.
- L'historique des migrations ne garantit pas que tous les objets ont été appliqués tels quels.
- Les profils Auth partagés entre applications nécessitent une réconciliation explicite.
- La clé publique Supabase est publique ; la sécurité doit rester dans RLS et les fonctions.
- Les tests de ce document sont un protocole ; ils n'ont pas été exécutés par le simple fait de les documenter.

## 8. Feu vert

Aucune bascule tant que :
- la sauvegarde restaurée est vérifiée ;
- les écarts de données sont expliqués ;
- les tests V16 passent ;
- les tests d'isolation inter-applications passent ;
- la configuration Auth, CORS et Storage est validée ;
- le retour arrière est testé ;
- l'autorisation de bascule est explicite.
