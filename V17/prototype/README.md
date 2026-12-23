# Prototype d’interface V17 — District de Tala-Tala

Ce dossier contient une première maquette navigable de V17. Il est volontairement isolé des fichiers V16 à la racine du dépôt.

## Lancer la maquette

Aucun paquet, compilation ou variable d’environnement n’est requis.

- Ouvrir `index.html` dans un navigateur récent.
- Pour un aperçu local plus fiable, lancer un serveur statique depuis ce dossier, par exemple : `python -m http.server 8000`, puis ouvrir `http://localhost:8000`.

## Contenu livré

- Tableau de bord responsive.
- Navigation entre les espaces : communautés, fidèles, familles, activités, offrandes et commissions.
- Écrans dédiés à chacun de ces modules, avec une présentation éditoriale et des repères fonctionnels propres.\n- Écran de connexion premium à l’état de maquette uniquement : aucun identifiant n’est accepté et aucune session n’est créée.
- Illustrations vectorielles originales intégrées au dépôt : architecture du district et visuel dédié à chacun des six modules.
- Aucun recours à des images distantes ni à des URL temporaires pour l’affichage du prototype.
- Navigation par hash et adaptation des modules aux petits écrans.
- Présentation des huit communautés connues du district.
- États de démonstration et interactions locales (menu mobile, navigation, notifications).
- Accessibilité de base : libellés de navigation, état actif, notification annoncée, fermeture du menu par Échap et prise en compte de la réduction des animations.

## Limites et sécurité

- Toutes les valeurs chiffrées sont fictives et ne décrivent pas les effectifs réels.
- Aucun appel à Supabase, aucune authentification, aucun stockage local et aucune donnée personnelle.
- Les espaces autres que le tableau de bord sont des écrans de démonstration : ils ne prétendent pas être des modules métier opérationnels.
- Ne pas ajouter de vraies données dans cette maquette.
- Ne pas configurer ce dossier comme racine de déploiement. Le prototype ne doit pas remplacer V16 ni être publié en production.
- La connexion backend attend la validation de l'isolation des environnements, des rôles et des politiques RLS.

## Direction d'interface

Palette sobre bleu nuit / or, surfaces claires, typographie Manrope et DM Sans, densité modérée, cartes lisibles et adaptation mobile. Les contenus pastoraux ne figurent pas dans le tableau de bord général.

## Authentification et accès

L'écran [connexion.html](./connexion.html) est une maquette visuelle : ses champs et son bouton sont désactivés. Il ne vérifie aucun identifiant et ne crée aucune session.

Avant toute connexion réelle, lire les documents de conception à la racine de `V17/` :
- [Authentification et accès sécurisé](../AUTHENTIFICATION-ET-ACCES-SECURISE.md)
- [Recette Auth et autorisations](../RECETTE-AUTHENTIFICATION-ET-AUTORISATIONS.md)
- [Exemples RLS non exécutables](../EXEMPLES-RLS-NON-EXECUTABLE.sql)

Aucun branchement Supabase, aucune migration et aucun accès à des dossiers réels ne sont inclus dans ce prototype.
