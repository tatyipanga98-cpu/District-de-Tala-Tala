# V17 — Statut de transition V16 vers V17

Date : 23 décembre 2026  
Branche : `v17/cohabitation-supabase-free`

## Décision

V16 est conservée et archivée sur `archive/v16-2026-12-23`. V17 est développée séparément. Le projet Supabase Free existant est conservé ; V17 cohabitera avec V16 et EG2026 par objets dédiés `v17_*`, sans modifier les objets historiques.

## État actuel

- Archive V16 et branche de travail V17 conservées.
- Architecture de cohabitation documentée.
- Migration candidate pour un premier socle V17 ajoutée sous `supabase/migrations/`.
- Tests structurels pgTAP et guide de tests locaux ajoutés.
- PR brouillon : https://github.com/tatyipanga98-cpu/District-de-Tala-Tala/pull/8
- Base active inspectée en lecture seule : aucun objet V17 détecté.
- Aucune migration V17 appliquée en production.
- Aucun rôle V17 réel attribué.
- Aucun déploiement ni remplacement de V16 effectué.

## Périmètre du premier lot candidat

- Registre d'attribution des rôles V17.
- Affectations communautaires explicites.
- Répertoire administratif minimal avec RLS par communauté.
- Protection des champs de périmètre et refus de l'auto-attribution.

Ce lot ne livre pas encore les modules opérationnels familles, activités, offrandes, commissions, actes, exports, documents ou suivi pastoral. La maquette HTML reste un prototype sans authentification ni backend.

## Conditions de bascule

1. Exécuter le schéma sur une instance locale Supabase et passer les tests pgTAP.
2. Réaliser les tests RLS/API avec plusieurs JWT fictifs et communautés distinctes.
3. Tester les refus pour les comptes V16 seuls, EG2026 seuls et Auth sans mandat V17.
4. Vérifier l'inventaire des objets V16/EG2026 avant/après.
5. Ajouter et tester le stockage privé dans un lot séparé.
6. Compléter les modules métier et la recette fonctionnelle.
7. Effectuer une revue de sécurité et tester le snapshot/rollback.
8. Fusionner et déployer uniquement après réussite de l'ensemble des contrôles.

**V17 n'est pas prête à remplacer V16. La PR reste en brouillon et la production demeure sur V16.**
