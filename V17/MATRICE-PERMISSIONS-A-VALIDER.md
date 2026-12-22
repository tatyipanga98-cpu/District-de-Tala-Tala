# V17 — Matrice de permissions à valider

Cette matrice est un document de décision. Les cases « À valider » ne sont pas des droits accordés. Aucun rôle applicatif existant n'est assimilé automatiquement à une fonction organisationnelle.

L'application doit appliquer les autorisations dans Supabase (RLS/fonctions serveur), pas uniquement dans l'interface.

## 1. Contraintes déjà décidées

| Acteur / périmètre | Règle acquise |
|---|---|
| RC | Consultation limitée à sa propre communauté. |
| Administration du district | Vue consolidée des huit communautés, sous réserve des restrictions des domaines confidentiels. |
| Responsables des commissions | Comptes rendus directement au RD, SRD et C.O ; pas de subordination au RC pour ce circuit. |
| RD, SRD, C.O | Autorités du district ; leur hiérarchie interne et leurs délégations précises ne sont pas déduites. |
| TALA-TALA CHORISTES 2026 | Application séparée ; aucun accès ou partage de base implicite. |

## 2. Matrice fonctionnelle — droits non encore décidés

Légende : **R** = règle confirmée ; **À valider** = décision attendue ; **Interdit par défaut** = aucun accès avant habilitation explicite.

| Domaine / action | RC | RD | SRD | C.O | Responsable commission | Administration technique |
|---|---|---|---|---|---|---|
| Rapports de sa communauté | R : périmètre propre | À valider | À valider | À valider | À valider selon mandat | À valider |
| Rapports des autres communautés | Interdit | À valider | À valider | À valider | À valider selon mission | À valider |
| Dossiers administratifs individuels | À valider | À valider | À valider | À valider | Interdit par défaut | Interdit par défaut |
| Données sacramentelles | Interdit par défaut | À valider | À valider | À valider | Interdit par défaut | Interdit par défaut |
| Liens et composition familiale | À valider | À valider | À valider | À valider | Interdit par défaut | Interdit par défaut |
| Notes pastorales confidentielles | Interdit par défaut | À valider explicitement | À valider explicitement | À valider explicitement | Interdit par défaut | Interdit par défaut |
| Dossiers sociaux nominatifs | À valider explicitement | À valider explicitement | À valider explicitement | À valider explicitement | Interdit par défaut | Interdit par défaut |
| Offrandes de sa communauté | À valider | À valider | À valider | À valider | À valider | À valider |
| Offrandes consolidées | Interdit par défaut | À valider | À valider | À valider | Interdit par défaut | À valider |
| Dossiers et rapports de commission | À valider | À valider | À valider | À valider | À valider : commission concernée | À valider |
| Correspondance et décisions du district | Interdit par défaut | À valider | À valider | À valider | Selon destinataire | À valider |
| Exports nominatifs | Interdit par défaut | À valider explicitement | À valider explicitement | À valider explicitement | Interdit par défaut | Interdit par défaut |
| Gestion des comptes et permissions | Interdit | À valider | À valider | À valider | Interdit | À valider |

## 3. Règles techniques minimales

- Refus par défaut pour toute nouvelle table.
- Chaque donnée communautaire porte un identifiant de communauté lorsque pertinent.
- Le périmètre communautaire est vérifié côté base avec l'identité authentifiée.
- Les dossiers pastoraux et sociaux utilisent des politiques et chemins d'accès séparés.
- Les opérations d'export sont contrôlées et journalisées.
- Les droits d'administration technique ne donnent pas automatiquement un droit de lecture métier sur les dossiers confidentiels.
- Toute délégation est datée, limitée dans le temps, attribuée à un compte nominatif et révocable.
- Les tests doivent vérifier l'accès autorisé et l'accès refusé entre deux communautés distinctes.

## 4. Décisions à prendre avant migration

1. Le RD, le SRD et le C.O disposent-ils des mêmes droits de lecture sur les dossiers individuels ?
2. Qui peut créer, corriger et vérifier une fiche individuelle ?
3. Qui peut consulter les données sacramentelles nominatives ?
4. Qui peut consulter les liens familiaux, et dans quel but ?
5. Quelles personnes habilitées peuvent consulter les notes pastorales ?
6. Qui peut consulter les dossiers sociaux nominatifs ?
7. Qui valide les déclarations d'offrandes et qui peut voir la consolidation ?
8. Quels responsables de commission ont accès aux rapports de leur commission, et qui reçoit les comptes rendus ?
9. Qui peut exporter des données nominatives, et quelles colonnes doivent être masquées ?
10. Qui administre les comptes et les délégations sans accéder au contenu confidentiel ?

Aucune migration V17 ne doit attribuer ces droits tant que les décisions correspondantes ne sont pas validées.
