# V17 — Plan opérationnel de séparation Supabase et continuité V16

Date : 23 décembre 2026  
Branche : `v17/fondations-dossiers`  
Statut : plan technique préparatoire — aucune création de projet, migration, copie de données ou modification de configuration effectuée.

## 1. Décision technique proposée

La solution recommandée est de donner à Tala-Tala un projet Supabase dédié et de laisser EG2026 dans son projet actuel, sous réserve de confirmation du propriétaire du projet et des contraintes de facturation.

Le projet actuellement actif `kpdyowuhxekajsbnormp` contient des objets des deux applications et deux identifiants Auth communs aux tables de profils des deux applications. La séparation par politiques RLS est insuffisante comme frontière d'architecture pour de nouveaux dossiers individuels, familiaux, sacramentels, pastoraux ou sociaux.

Le projet `bibwdfmefbnocaofvjey` a été mis en pause précédemment. Il ne doit pas être réactivé ni réutilisé automatiquement : son état, son contenu et son adéquation doivent être vérifiés avant toute décision.

## 2. Ce que la séparation doit préserver

### Tala-Tala
- Les huit communautés et leurs identifiants stables.
- Les profils, rôles et rattachements communautaires.
- Les 998 rapports observés lors de l'audit précédent, leurs intervenants, actes, contrôles et validations.
- Le workflow V16, les codes de rapport, l'idempotence, les corrections liées, les exports et les statistiques.
- Les comptes existants, dans la mesure où leur appartenance à Tala-Tala est confirmée.
- Les règles CDF/USD séparées.

### EG2026
- Toutes les tables et données EG2026, sans modification.
- Ses comptes et rôles, dans la mesure où leur appartenance à EG2026 est confirmée.
- Ses fonctions, politiques, journaux, documents et workflows.
- Le site et les Edge Functions qui dépendent de son projet actuel, sans changement involontaire.

### Règle absolue
Aucun objet EG2026 ne doit être copié dans le projet cible Tala-Tala. Aucun objet Tala-Tala ne doit être supprimé de la source tant que la copie, les contrôles, la bascule et le retour arrière ne sont pas acceptés.

## 3. Inventaire préalable — sources de configuration applicative

Dans le dépôt V16, la configuration publique Tala-Tala est définie dans :
- `config.js` : URL Supabase et clé publishable ;
- `js/api.js` : valeurs de repli de l'URL et de la clé ;
- `supabase/functions/swift-api/index.ts` : utilise les variables d'environnement du projet dans lequel la fonction est déployée ;
- les redirections Auth, paramètres SMTP, URL de site et paramètres de sécurité sont à inventorier dans le Dashboard.

L'URL du projet et la clé publishable ne sont pas des secrets. Elles identifient le projet et sont destinées à être publiques. La protection des données dépend de RLS, des privilèges SQL, des fonctions et de la configuration Auth. Aucune clé `service_role` ou clé secrète ne doit être placée dans `config.js`, `js/api.js` ou tout code navigateur.

**Point important :** modifier uniquement `config.js` ne suffit pas. `js/api.js` contient une configuration de repli codée en dur. Les deux emplacements doivent être mis à jour dans une branche de préparation et vérifiés ensemble pour éviter qu'une ancienne copie de l'application se reconnecte à l'ancien projet.

## 4. Préparation du projet cible

Avant tout transfert :
1. Confirmer le propriétaire et le compte de facturation.
2. Créer un projet Supabase Tala-Tala distinct dans la région validée, avec une formule approuvée.
3. Noter son URL, son project ref et sa clé publishable ; ne jamais écrire de clé secrète dans Git.
4. Activer les protections Auth adaptées, dont la protection contre les mots de passe divulgués.
5. Configurer les domaines autorisés, redirections, SMTP, durée de session et paramètres de sécurité.
6. Vérifier les versions Postgres/extensions et les paramètres régionaux nécessaires.
7. Configurer les sauvegardes et tester une restauration avant import.
8. Déployer les Edge Functions Tala-Tala avec les secrets stockés exclusivement dans Supabase.
9. Restreindre CORS aux domaines réels de Tala-Tala et aux domaines de prévisualisation strictement nécessaires.
10. Ne créer aucun bucket public. Les futurs buckets de photos et documents doivent être privés avec politiques Storage et URL signées courtes.

## 5. Stratégie de transfert des données

Le transfert doit être contrôlé et reproductible, jamais effectué par copie manuelle d'un tableau de bord.

### Phase A — Snapshot de référence
- Exporter le schéma source complet et les définitions réelles des fonctions, triggers, contraintes, index, politiques et privilèges.
- Réaliser un dump de données Tala-Tala uniquement.
- Exporter les identifiants des communautés et leurs relations.
- Établir des comptages source par table et des sommes de contrôle de fichiers.
- Stocker les sauvegardes dans un emplacement privé, chiffré, à accès restreint.

### Phase B — Reconstruction du schéma cible
- Appliquer un ensemble de migrations propres à Tala-Tala, validées sur une base locale ou de préproduction.
- Ne pas importer les schémas EG2026.
- Vérifier chaque fonction SECURITY DEFINER, son propriétaire, son search_path et ses ACL.
- Recréer les politiques RLS et privilèges de façon explicite.
- Vérifier l'absence de vues ou fonctions exposant involontairement les données.
- Recréer les index et contraintes après examen des dépendances.
- Rejouer les tests V16 et les tests d'isolation.

### Phase C — Identités et Auth
- Ne pas copier les UUID de comptes entre projets en supposant que les utilisateurs Auth existent déjà.
- Établir une correspondance vérifiée entre chaque compte Tala-Tala et son identité Auth.
- Confirmer l'adresse e-mail et l'autorisation de transfert pour chaque compte.
- Créer les utilisateurs dans le nouveau projet via un mécanisme administratif sécurisé.
- Faire définir un nouveau mot de passe ou utiliser un processus de récupération sécurisé.
- Ne pas exporter les mots de passe, jetons de session, refresh tokens ou secrets.
- Révoquer les sessions de l'ancien projet uniquement au moment de bascule convenu.
- Vérifier les comptes à double profil au cas par cas, sans transférer automatiquement leur profil EG2026.

### Phase D — Vérification des données
Comparer source et cible, au minimum :
- nombre de communautés actives et correspondance des identifiants ;
- nombre de profils par rôle, sans divulguer les données nominatives dans le rapport ;
- nombre de rapports par statut ;
- nombre d'intervenants, d'actes, de contrôles et de validations ;
- rapports corrigés et liens entre originaux et corrections ;
- montants et devises, sans mélanger CDF et USD ;
- journaux nécessaires à la traçabilité ;
- contraintes, index, séquences et fonctions transactionnelles ;
- exports PDF/CSV et résultats statistiques sur les mêmes jeux de données.

Les écarts doivent être expliqués et approuvés avant la bascule.

## 6. Bascule applicative — uniquement après validation

1. Geler les écritures pendant la fenêtre annoncée.
2. Effectuer le dernier export incrémental ou snapshot.
3. Importer et contrôler les dernières données.
4. Déployer la version Tala-Tala configurée vers le nouveau projet, d'abord en prévisualisation.
5. Tester connexion, renouvellement de session, récupération de mot de passe, lecture, saisie, contrôle, validation, correction, exports et synchronisation.
6. Faire une recette avec les rôles communautaires et commissionnaires.
7. Basculer le domaine vers la version approuvée.
8. Contrôler les journaux, erreurs, compteurs et accès pendant la période de surveillance.
9. Conserver l'ancien projet sans écriture jusqu'à la fin de la période de retour arrière.

## 7. Retour arrière

Le retour arrière doit être préparé avant la bascule :
- conserver une sauvegarde source intacte ;
- conserver les anciennes variables de configuration et le déploiement V16 stable ;
- documenter la procédure de retour du domaine et de la configuration ;
- éviter toute écriture simultanée sur les deux projets ;
- si des écritures ont eu lieu dans le nouveau projet, réconcilier ces données avant de revenir à l'ancien projet, afin de ne pas perdre des rapports ou corrections ;
- ne pas supprimer ni mettre en pause le projet source tant que la période de stabilisation n'est pas terminée.

## 8. Contrôles de sortie obligatoires

- [ ] Projet cible dédié créé avec formule et région approuvées.
- [ ] Sauvegarde source restaurée avec succès en environnement isolé.
- [ ] Schéma cible Tala-Tala uniquement.
- [ ] Comptages et sommes de contrôle réconciliés.
- [ ] Comptes Tala-Tala réconciliés et accès vérifiés.
- [ ] Aucun compte EG2026 importé par erreur.
- [ ] Tests RLS communautaires et inter-applications passés.
- [ ] Tests V16 de non-régression passés.
- [ ] Edge Functions sécurisées, CORS restreint et secrets configurés.
- [ ] Redirections Auth et domaines validés.
- [ ] Procédure de rollback testée.
- [ ] Autorisation de bascule donnée.

## 9. Actions expressément non réalisées

Ce document n'autorise pas :
- la création ou la facturation d'un nouveau projet ;
- la réactivation du projet précédemment mis en pause ;
- le transfert de données ou d'utilisateurs ;
- la révocation des sessions ;
- la modification des Edge Functions ou des politiques ;
- le changement de `config.js` ou `js/api.js` ;
- le déploiement ou le changement DNS ;
- la suppression ou la mise en pause du projet source.

**Statut final : plan prêt pour revue. L'étape de transfert reste bloquée jusqu'à validation du projet cible, du coût et de la frontière d'exploitation.**
