# V17 — Espace opérationnel du District de Tala-Tala

V17 est isolée de V16. L’entrée de l’espace de travail est `workspace.html` (l’`index.html` de ce dossier y redirige). La page est protégée par Supabase Auth et les opérations sont limitées par les politiques RLS de la base.

## Modules de l’espace

- **Vue d’ensemble** : indicateurs issus des données réelles, sans chiffres de démonstration.
- **Répertoire des fidèles** : création, consultation, modification, archivage non destructif et historique.
- **Familles** : dossiers familiaux et liens déclarés (parent, enfant, conjoint, tuteur, autre). Aucun lien n’est inféré automatiquement.
- **Activités** : planification communautaire et activités du district.
- **Offrandes** : saisie CDF/USD, soumission et validation.
- **Secrétariat** : registre des correspondances reçues et expédiées, suivi des dossiers.
- **Archives** : dépôt et téléchargement temporaire de documents dans un bucket privé V17.
- **Commissions** : membres, responsables, programmes, activités et rapports périodiques.

## Fonctions organisationnelles et permissions techniques

Les fonctions organisationnelles sont enregistrées séparément des permissions techniques :
- RD : Responsable de district
- SRD : Suppléant du responsable de district
- C.O : Chargé d'organisation
- RC : Responsables de communautés
- Responsable de commission

Les autorités RD, SRD et C.O disposent d’un accès de district aux indicateurs, aux rapports soumis, au secrétariat et aux archives de district. Le RC est limité à sa communauté. Le responsable de commission et le rapporteur ne voient que leur commission. Un compte peut cumuler une fonction et une permission technique, sans que l’application invente de relation hiérarchique.

Les permissions techniques restent distinctes :
- `technical_admin` : administration V17
- `district_reader` : lecture agrégée du district
- `community_registrar` : accès de saisie à la communauté affectée
- `commission_reporter` : saisie des rapports de la commission affectée

## Base de données et sécurité

Les migrations V17 sont additives. Elles ne suppriment aucune table et ne modifient pas les objets EG2026. Les tables opérationnelles V17 utilisent RLS en mode forcé, des permissions explicites et un journal d'audit. Les rapports de commission sont adressés par défaut au RD, au SRD et au C.O ; leur contenu est verrouillé après soumission, puis une autorité peut le valider ou le retourner sans modifier le contenu.

Les archives utilisent le bucket privé `v17-archives`, limité à 20 Mo et à PDF, PNG, JPEG, DOCX et XLSX. Les liens de téléchargement sont temporaires. Aucun secret `service_role` n'est envoyé au navigateur.

La page d'accueil statique de démonstration a été remplacée par l'entrée authentifiée : aucun chiffre fictif n'est affiché comme donnée réelle.

## Préparation et recette

1. Appliquer les migrations V17 dans l'ordre chronologique indiqué dans `supabase/migrations`.
2. Vérifier les comptes Auth, puis attribuer les fonctions organisationnelles et permissions techniques réelles.
3. Tester les parcours avec un compte administrateur, un RD/SRD/C.O, un RC, un responsable de commission et un rapporteur.
4. Vérifier l'isolation entre communautés, la lecture sans données individuelles pour les autorités de district, les soumissions/retours de rapports, et les permissions de stockage.
5. Contrôler la navigation mobile, les erreurs réseau, les liens de téléchargement et les journaux d'audit.
6. Faire valider la recette métier avant toute bascule du domaine principal.

## Lancer localement

Depuis ce dossier :

```bash
python -m http.server 8000
```

Ouvrir ensuite `http://localhost:8000/workspace.html`. Les écrans connectés nécessitent une configuration Supabase publique valide dans le fichier de configuration à la racine.

V16 reste l'entrée de production tant que la recette V17 et l'autorisation de bascule ne sont pas confirmées.
