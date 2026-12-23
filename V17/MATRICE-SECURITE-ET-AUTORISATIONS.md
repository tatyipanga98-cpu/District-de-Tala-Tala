# V17 — Matrice de sécurité et modèle d'autorisation

Date : 23 décembre 2026  
Branche : `v17/fondations-dossiers`  
Statut : spécification de sécurité — à valider avant toute policy ou GRANT.

## 1. Décision d'architecture

La V17 doit être construite dans un projet Supabase distinct de celui qui héberge actuellement V16 et EG2026, ou dans un environnement isolé explicitement démontré comme étanche. L'audit a relevé un partage du projet, du schéma public et de certains identifiants Auth. Ce constat ne prouve pas une fuite actuelle, mais il interdit d'ajouter des données familiales et pastorales avant des tests d'isolation.

Le schéma de conception `v17_private` est fermé par défaut :
- aucun accès direct via Data API ;
- aucun GRANT à `anon` ou `authenticated` ;
- RLS activé et forcé sur chaque table ;
- aucune policy permissive tant que les rôles et périmètres ne sont pas confirmés ;
- accès applicatif ultérieur par fonctions serveur étroites, contrôlées et journalisées.

## 2. Matrice initiale (les droits non validés restent refusés)

| Domaine | RC de sa communauté | Commission | RD / SRD / C.O | Admin technique |
|---|---|---|---|---|
| Répertoire individuel | Lecture/édition limitée à sa communauté, à valider | Aucun droit global | Agrégats par défaut ; accès nominatif à définir | Support technique sans droit pastoral |
| Coordonnées privées | Masquées par défaut ; besoin opérationnel à valider | Refus | Refus par défaut | Refus |
| Foyers et relations | Seulement si toutes les personnes sont dans son périmètre ; sinon refus | Refus | Agrégats uniquement | Refus |
| Étapes administratives/sacramentelles | Accès séparé à valider | Refus par défaut | Refus par défaut | Refus |
| Notes pastorales | Refus | Refus | Aucun accès automatique | Aucun accès de contenu |
| Offrandes | Saisie/consultation de sa communauté selon circuit à valider | Aucun droit | Validation/agrégats selon mandat confirmé | Support sans modification métier |
| Rapports de commission | Aucun droit par défaut | Création et suivi de sa commission | Destinataires directs RD, SRD et C.O ; accès précis à confirmer | Support |
| Journal d'audit | Aucun | Aucun | Auditeurs nommés seulement | Accès opérationnel minimal, lui-même audité |

**Principe :** la colonne « RD / SRD / C.O » ne signifie pas que ces trois fonctions possèdent les mêmes droits. La matrice est volontairement conservatrice ; chaque fonction doit être spécifiée séparément.

## 3. Règles RLS à implémenter et tester

1. Le périmètre d'un RC est dérivé d'une affectation active vérifiée côté base, jamais d'un champ modifiable par le navigateur.
2. Le rôle organisationnel est stocké dans un registre de mandats contrôlé ; ne jamais faire confiance à `user_metadata` ou à une valeur envoyée par le client.
3. Une mise à jour doit vérifier le périmètre dans `USING` et dans `WITH CHECK`, afin d'empêcher le transfert d'une fiche vers une autre communauté.
4. Les jointures familiales ne doivent pas élargir le périmètre : une requête qui touche deux personnes de communautés différentes doit être refusée ou ne retourner que les données explicitement autorisées.
5. La visibilité d'un dossier pastoral nécessite une autorisation nominative active sur ce dossier, avec date de validité et motif ; aucune fonction de district ne reçoit un accès global implicite.
6. Les notes pastorales sont inaccessibles au Data API. Les fonctions d'accès doivent vérifier `auth.uid()`, l'autorisation active, la finalité et journaliser l'accès sans copier le texte.
7. Les vues consolidées de district ne présentent que des agrégats avec seuil minimal anti-réidentification ; pas de filtre permettant de retrouver une personne à partir d'un petit groupe.
8. Les offres CDF et USD restent des lignes séparées, avec validation distincte et traçabilité de correction.
9. Les exports sont une permission spécifique, limitée par période, communauté et finalité ; chaque export est journalisé.
10. Les administrateurs techniques ne deviennent pas automatiquement responsables pastoraux ni validateurs financiers.

## 4. Anti-patterns interdits

- `TO authenticated USING (true)` ;
- accès global fondé uniquement sur le rôle `authenticated` ;
- décision d'autorisation fondée sur `raw_user_meta_data` / `user_metadata` ;
- confiance dans `community_id` envoyé par le client ;
- autorisation familiale héritée du lien parent/conjoint ;
- notes pastorales dans les caches PWA, notifications, analytics ou logs ;
- vues qui contournent RLS sans `security_invoker = true` lorsque cela s'applique ;
- fonctions `SECURITY DEFINER` exposées dans `public` ou exécutables par `PUBLIC` sans contrôle strict ;
- clés `service_role` dans le navigateur ;
- CORS wildcard sur les fonctions d'administration.

## 5. Conditions de feu vert sécurité

- [ ] Projet V17 séparé et identifié ; aucune donnée V16/EG2026 copiée sans plan approuvé.
- [ ] Configuration Data API / schémas exposés documentée.
- [ ] Identités et mandats organisationnels rapprochés et vérifiés.
- [ ] Policies testées avec des comptes de chaque communauté et de chaque fonction.
- [ ] Tests négatifs cross-community et cross-application réussis.
- [ ] Journalisation des accès sensibles et exports vérifiée.
- [ ] Sauvegarde restaurée dans un environnement de test.
- [ ] Revue des advisors Supabase sans alerte critique non traitée.
- [ ] Test de non-régression des rapports et validations V16 terminé avant toute cohabitation ou migration.
