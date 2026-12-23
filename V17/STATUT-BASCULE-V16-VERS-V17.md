# Passage de V16 à V17 — statut et conditions de bascule

Date de référence : 23 décembre 2026.

## Décision de conservation

La version V16 est préservée dans GitHub sur la branche `archive/v16-2026-12-23`, créée depuis le commit de référence de `main` (`76b13cc4708293282b0108f3fbae76fcae903d9a`). La branche `main` reste intacte tant que V17 n'a pas passé la recette.

## État réel de V17

La branche `v17/fondations-dossiers` contient actuellement :
- les documents de cadrage, d'architecture, de sécurité et de migration ;
- un prototype HTML/CSS/JavaScript navigable ;
- des données fictives uniquement.

Elle ne contient pas encore une application métier opérationnelle :
- aucun branchement Supabase ;
- aucune authentification réelle ;
- aucune persistance des fiches, familles, activités ou offrandes ;
- aucune politique RLS V17 exécutée ni testée ;
- aucun parcours métier complet ni test de non-régression V16.

Le prototype indique explicitement qu'il ne doit pas être publié comme remplacement de V16. Il ne constitue donc pas un candidat de production à ce stade.

## Conditions obligatoires avant remplacement de V16

1. Finaliser le modèle de données V17 et la matrice des permissions.
2. Préparer des migrations additives et réversibles, sans supprimer les objets V16 nécessaires.
3. Vérifier la sauvegarde et la restauration de la base, des fichiers et des paramètres d'application.
4. Connecter l'authentification réelle et appliquer les politiques RLS avec refus par défaut.
5. Reprendre les fonctions V16 indispensables : rapports de service divin, contrôles, validations, corrections, statistiques et exports.
6. Implémenter les modules V17 annoncés sans afficher de données fictives comme données réelles.
7. Exécuter les tests unitaires, intégration, RLS multi-rôles, mobile et non-régression.
8. Réaliser une recette utilisateur et vérifier les sauvegardes avant la bascule.
9. Seulement après validation, proposer le remplacement de `main` et le déploiement de production.

## Règle de sécurité

Ne jamais basculer le prototype de démonstration sur `main` ou sur le domaine de production. Garder V16 disponible dans l'archive et conserver un chemin de retour arrière jusqu'à la validation de V17.
