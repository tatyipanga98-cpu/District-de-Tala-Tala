# DESIGN.md — District de Tala-Tala

Application interne d'un district d'église à Kinshasa : rapports de culte, membres, serviteurs, orphelins. Usage principal : téléphone.

## 1. Sources analysées (extraction Firecrawl « branding », 26 décembre 2026)

| Source | Couleurs | Polices | Formes et ombres | Logo |
|---|---|---|---|---|
| [Wise](https://wise.com) | #9FE870, #163300, #37517E, texte #0E0F0C | Inter, Wise Sans | base 4 ; boutons 9999px ; cartes 30px | [logo.png](https://wise.com/public-resources/assets/logos/wise-personal/logo.png) |
| [Monzo](https://monzo.com) | #FF4F40, #091723 | Monzo Sans Text / Display | base 4 ; rayon 16px ; boutons 500px / 128px ; anneau 4px rgb(190,222,239) | [logo](https://monzo.com/static/images/monzo-logo-stacked.svg) |
| [Wave](https://www.wave.com/en/) | #1DC4FF, #0E0D5D, #007BFF | Inter, GT Walsheim | base 4 ; rayon 4px ; ombre 0 4px 8px à 5 % | [logo](https://www.wave.com/img/nav-logo.png) |
| [Flutterwave](https://flutterwave.com/us/) (fintech africaine) | #262C55, accent #FB4E20, texte #1D1D1D | Moderat | base 4 ; boutons 10px ; cartes 16px, ombre forte | [icône](https://flutterwave.com/icon.png) |

**Limites.** Ce sont des sites vitrines, pas les applications. Les tailles de titres extraites sont peu fiables (Flutterwave : h1 à 16px). Wave n'a renvoyé aucun bouton. Ce sont des produits financiers : on leur emprunte la clarté mobile, pas l'identité.

## 2. Analyse

### Trois patterns retenus
1. **Une couleur profonde porte la couleur vive** (Wise, Wave, Monzo, Flutterwave). Ici : nuit et bleu royal, lumière en accent.
2. **Actions en pilule, contenants très arrondis** (Wise, Monzo). Une action se reconnaît sans lire.
3. **Grille de base 4** (les quatre sources).

### À éviter
- Les titres géants de Wise (96px) : sur téléphone, ils chassent le contenu.
- Le champ transparent sans contour de Wise : illisible en plein soleil.
- Le vert acide de Wise et le corail de Monzo : ce sont leurs signatures, pas la nôtre.
- Les cartes sombres à ombre lourde de Flutterwave : ternes et coûteuses sur un petit écran.
- Le corps de texte à 14px de Wave : trop petit.
- Les polices propriétaires (Wise Sans, Monzo Sans, GT Walsheim, Moderat).
- Les tics « générés » : dégradés partout, cartes toutes identiques, petites étiquettes en capitales, animations sans raison.

## 3. Couleurs

La palette vient de l'identité du district (logo et habillage validé), pas des sites analysés. La « flamme » est un choix de direction artistique, absent du logo.

| Rôle | Jeton | Clair | Justification | Contraste |
|---|---|---|---|---|
| Primaire | `--royal` | #0b22a0 | Bleu du district ; actions, titres | blanc dessus 12,0 |
| Secondaire | `--night` | #050c3d | En-têtes, accueil, connexion | — |
| Accent lumière | `--sky` | #12a0f0 | Sur fond nuit seulement | 6,5 sur nuit ; 2,9 sur blanc (interdit en texte) |
| Accent cœur | `--heart` | #e3101b | À corriger, rare | blanc dessus 4,8 |
| Accent flamme | `--flame` | #ffc75f | Sélection dans la constellation | 12,1 sur nuit |
| Succès | `--good` / `--good-bg` | #0f6b3a / #e4f4eb | Envoyé, validé | 5,8 |
| Alerte | `--warn` / `--warn-bg` | #8a4b00 / #fcefd6 | En attente | 6,0 |
| Erreur | `--bad` / `--bad-bg` | #b3001b / #fde5e8 | Refus, échec | 6,0 |
| Information | `--info` / `--info-bg` | #0b3a9e / #e2ebff | Repère neutre | 8,3 |
| Fond / surface | `--paper` / `--card` | #f4f6fd / #ffffff | Blanc teinté de bleu | — |
| Texte / discret | `--ink` / `--muted` | #0a123f / #5b648c | | 16,6 / 5,3 sur fond |
| Filet / contour de champ | `--line` / `--field` | #e0e4f3 / #7981ab | Le contour de champ passe de 1,6 à 3,8 | 3,8 |

Sombre : fond #070b24, surface #10163a, texte #eef1ff, discret #9aa3cc, champ #6471b8 (3,8).

## 4. Typographie

- **Marcellus** : titres et grands chiffres, graisse 400.
- **Figtree** : tout le reste, 400 (texte), 650 (actions), 700 (sous-titres).
- Polices hébergées dans l'application (utilisables hors ligne).

| Niveau | Taille / interligne | Usage |
|---|---|---|
| Affiche | clamp 32–51px / 1,1 | Connexion |
| Titre 1 | clamp 29–42px / 1,15 | Accueil |
| Titre 2 | 27px / 1,2 | Écran, formulaire |
| Titre 3 | 18px / 1,25 | Carte |
| Corps | 16px / 1,45 | Texte, champs |
| Petit | 14px / 1,4 | Légendes (minimum) |

Pas de petites capitales ni d'étiquettes en majuscules.

## 5. Espacement

`--s-1` 4 · `--s-2` 8 · `--s-3` 12 · `--s-4` 16 · `--s-6` 24 · `--s-8` 32 · `--s-12` 48 · `--s-16` 64 (px).
4–8 à l'intérieur d'un élément, 12–16 entre éléments, 24–32 entre blocs, 48–64 autour d'une scène.

## 6. Rayons, ombres, bordures

| Jeton | Valeur | Usage |
|---|---|---|
| `--r-s` | 8px | Petits éléments |
| `--r` | 12px | Champs |
| `--r-lg` | 20px | Cartes, modales |
| `--r-pill` | 999px | Boutons, badges |
| `--shadow-1` | 0 1px 2px à 6 % | Ligne de liste |
| `--shadow-2` | 0 18px 36px -28px à 45 % | Carte |
| `--shadow-3` | 0 24px 48px -20px à 55 % | Modale |
| `--b` | 1px | Filets et contours |
| `--ring` | 2px de surface + 3px bleu | Focus clavier |

## 7. Composants

- **Bouton primaire** : pilule, dégradé royal, texte blanc, 44px. Une seule action primaire par écran.
- **Secondaire** : pilule, fond de surface, contour `--field`.
- **Discret (ghost)** : texte seul, fond teinté au survol.
- **Champs** : libellé au-dessus, 48px, texte 16px (pas de zoom sur iPhone), anneau au focus.
- **Cartes** : surface, filet, rayon 20, filet de lumière en haut pour les cartes importantes.
- **Badges** : pilule teintée, toujours un mot (jamais la couleur seule).
- **Navigation** : un bouton central ouvre les destinations en rosace.
- **Modales** : feuille en bas sur téléphone, boîte centrée au-delà de 600px.

### Extraits de code
```html
<button class="btn primary">Envoyer le rapport</button>
<button class="btn">Enregistrer le brouillon</button>
<button class="btn ghost">Annuler</button>

<div class="field">
  <label for="nom">Nom complet</label>
  <input id="nom" autocomplete="name">
</div>

<article class="card">
  <h3>Culte du dimanche</h3>
  <span class="chip good">Envoyé</span>
</article>

<div class="overlay">
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="t">
    <h2 id="t">Se déconnecter ?</h2>
    <p>Les éléments non envoyés restent sur ce téléphone.</p>
    <div class="row end"><button class="btn ghost">Annuler</button><button class="btn primary">Se déconnecter</button></div>
  </div>
</div>
```
```css
.btn.primary { border-radius: var(--r-pill); background: var(--grad-brand); color:#fff; min-height:44px; }
.btn:focus-visible { box-shadow: var(--ring); }
.chip.good { background: var(--good-bg); color: var(--good); padding: var(--s-1) var(--s-3); border-radius: var(--r-pill); }
```

## 8. Moodboard

- **Mots-clés** : lumière, rassemblement, dignité, clarté, huit communautés.
- **Matières** : nuit profonde, rayons, halos, papier bleuté.
- **Iconographie** : constellation (communautés), rosace (navigation), médaillons (personnes, initiales). Pas d'images génériques ; pas de photos d'enfants.

## 9. Principes UX

1. **Hiérarchie** : une question par écran, une action principale.
2. **Retour** : chaque envoi dit « envoyé », « en attente » ou « refusé, voici pourquoi ».
3. **Hors ligne** : rien ne se perd ; ce qui attend est visible.
4. **Accessibilité (cible AA)** : texte 4,5:1, contours 3:1, cibles 44px, focus visible, mouvement réduit respecté, jamais la couleur seule.
5. **Sobriété** : un seul geste spectaculaire par écran.

## 10. Wireframes des écrans clés

```
CONNEXION            ACCUEIL               MEMBRES
[ rayons + logo ]    [en-tête nuit]        [médaillons : Vue,
  Tala-Tala          [héros : salutation]   Serviteurs, Membres,
  devise             [constellation : 8     Orphelins, À compléter]
 ┌─ feuille ──┐       communautés]         [recherche]
 │ e-mail     │      [à faire / en attente][pastilles communautés]
 │ mot de passe│                           [fiches à initiales]
 │ (Entrer)   │         ( ◉ rosace )          ( ◉ )
 └────────────┘

SAISIE DU RAPPORT    FICHE                 COMPTE
[titre + filet]      [en-tête nuit : nom]  [médaillon initiales]
① Service            [informations]        [nom, rôle]
② Présences          [sacrements]          [réglages]
③ Offrandes          (Modifier)            (Se déconnecter)
(Envoyer)
```
