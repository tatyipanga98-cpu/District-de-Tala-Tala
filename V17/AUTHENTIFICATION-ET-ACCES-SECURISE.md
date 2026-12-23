# V17 — Authentification et accès sécurisé

**Statut : conception et préparation uniquement. Aucun accès réel n'est encore activé.**  
**Périmètre :** nouvelle application District de Tala-Tala V17. Ce document ne modifie ni EG2026, ni V16, ni TALA-TALA CHORISTES 2026.

## 1. Décision de sécurité préalable

Le projet Supabase actuellement actif contient encore des objets et des données appartenant à Tala-Tala V16 et à EG2026 dans le même projet. Les RLS observées limitent plusieurs lectures, mais cette cohabitation ne constitue pas une isolation physique. V17 prévoit des dossiers individuels, familiaux et potentiellement pastoraux : aucune de ces données ne doit être créée dans cette base partagée.

**Condition de mise en service :** provisionner un projet Supabase dédié à V17, après validation explicite de l'organisation et du coût éventuel. Refaire l'audit des schémas exposés, Auth, Storage, fonctions, politiques et clés sur ce projet vierge. Ne pas copier les données V16/EG2026 par défaut.

## 2. Modèle d'identité

- Authentification nominative par e-mail et mot de passe pour les personnes autorisées.
- Pas d'inscription publique.
- Les comptes sont créés sur invitation par un administrateur habilité, avec confirmation de l'adresse et changement du mot de passe provisoire au premier accès.
- Aucun compte partagé entre plusieurs responsables.
- Désactivation immédiate d'un compte lors d'un départ ou d'un changement d'affectation, avec révocation des sessions.
- Réinitialisation par lien à usage unique, durée courte, redirection strictement autorisée.
- Protection contre les mots de passe compromis activée, longueur minimale renforcée et limitation des tentatives.
- MFA TOTP obligatoire pour les comptes d'administration et les autorités du district avant accès aux fonctions sensibles; extension aux autres rôles à décider.
- Notifications de sécurité activées pour changement de mot de passe, e-mail et facteurs MFA.

Les rôles et appartenances ne doivent jamais provenir de `user_metadata`, d'un champ de formulaire ou d'une valeur contrôlée par le navigateur. Les autorisations sont établies côté serveur dans des tables d'administration protégées, ou dans des claims `app_metadata` alimentés exclusivement par un processus de confiance. Les changements d'affectation doivent provoquer un renouvellement des claims/session.

## 3. Rôles et périmètres

| Profil | Périmètre de principe | Limites |
|---|---|---|
| RD | Vue consolidée du district selon les fonctions autorisées | Pas d'accès automatique à toutes les notes pastorales |
| SRD | Fonctions de district qui lui sont explicitement attribuées | Ne pas supposer une hiérarchie technique non validée |
| C.O | Fonctions d'organisation du district qui lui sont explicitement attribuées | Ne pas supposer une hiérarchie technique non validée |
| RC | Dossiers administratifs et activités de sa propre communauté | Aucune lecture d'une autre communauté |
| Responsable de commission | Dossiers et activités de sa commission | Compte rendu direct au RD, SRD et C.O; pas de subordination au RC |
| Adjoint de commission | Fonctions déléguées dans sa commission | Pas d'administration générale des comptes |
| Administrateur technique | Gestion technique des comptes et paramètres | Pas d'accès pastoral implicite; actions privilégiées auditées |

Le rôle fonctionnel et le périmètre d'affectation sont deux attributs distincts. Un utilisateur peut avoir plusieurs affectations explicites; aucune relation n'est déduite du titre.

## 4. Matrice de données

- Référentiel public minimal : communautés et listes de référence non sensibles.
- Dossiers individuels : lecture/écriture limitée à l'affectation et au besoin fonctionnel.
- Dossiers familiaux : accès explicite au dossier et aux liens autorisés; pas de recherche transversale par défaut.
- Offrandes : accès distinct par fonction; CDF et USD conservés séparément.
- Notes pastorales : espace séparé, accès nominatif et strictement nécessaire; RD/administrateur ne reçoit pas un accès global automatique.
- Journal d'audit : accès en lecture restreint; pas de modification ou suppression par les utilisateurs ordinaires.

Le modèle de rôles seul n'est pas suffisant : chaque politique doit aussi vérifier la communauté, la commission, le dossier et l'action demandée.

## 5. Architecture d'authentification

- Application cible : Next.js App Router + TypeScript strict.
- Intégration Supabase SSR avec PKCE et cookies sécurisés, pas de jetons d'accès conservés dans `localStorage`.
- Client serveur créé par requête; jamais de client partagé entre utilisateurs dans une variable de module.
- Vérification serveur de l'identité via `getUser()` sur les routes protégées; un contrôle local de JWT ou un masquage d'interface ne suffit pas.
- Routes protégées par défaut; redirection vers connexion si session absente, refus 403 si rôle/périmètre insuffisant.
- Réponses des routes authentifiées avec `Cache-Control: private, no-store`; aucune ISR/CDN partagée sur contenu personnalisé ou réponse qui rafraîchit une session.
- Clé publishable uniquement côté navigateur. Clé secrète/service_role exclusivement côté serveur, dans les secrets de déploiement, jamais préfixée `NEXT_PUBLIC_`.
- Validation côté serveur de chaque entrée, limitation de débit sur connexion, récupération et fonctions d'administration.
- CORS limité aux origines exactes de production et de préproduction.
- Protection CSRF adaptée aux mutations utilisant des cookies, CSP, HSTS et politique de sécurité des référents.

## 6. Autorisation et RLS

- RLS activée sur chaque table exposée; privilèges SQL minimaux en complément.
- Chaque politique `UPDATE` inclut `USING` et `WITH CHECK`, ainsi qu'une politique SELECT nécessaire.
- Les vérifications de rôle s'appuient sur une source de confiance; aucun rôle provenant de `raw_user_meta_data`.
- Les fonctions `SECURITY DEFINER` sont exceptionnelles, placées hors schéma exposé, avec `search_path` vide, références qualifiées, vérification de `auth.uid()` et ACL EXECUTE minimales.
- Toute fonction RPC est traitée comme une API publique potentielle : validation de l'identité, du rôle, du périmètre et de chaque identifiant.
- Les identifiants fournis par le client ne confèrent jamais de droit d'accès (prévention IDOR/BOLA).
- Les politiques sont testées avec plusieurs utilisateurs et communautés; les tests couvrent aussi les tentatives d'accès direct par URL, RPC et Storage.

## 7. Fichiers et données sensibles

- Bucket privé, jamais public pour les dossiers ou pièces personnelles.
- Chemins de fichiers non prédictibles et politiques Storage liées au dossier et au périmètre autorisés.
- URL signées de courte durée générées après contrôle serveur.
- Validation MIME réelle, taille, extension, antivirus/inspection et journalisation des téléchargements/exportations.
- Pas de cache hors ligne pour dossiers individuels, familiaux, notes pastorales ou offrandes.
- Purge des données en mémoire/cache lors de déconnexion, expiration, changement de compte ou révocation de session.

## 8. Journalisation

Journaliser au minimum : succès/échec de connexion sans secret, création/invitation/désactivation de compte, changement de rôle ou d'affectation, reset de mot de passe, enrôlement/retrait MFA, consultation et export de dossiers sensibles, accès aux pièces jointes, refus d'accès et opérations administratives.

Le journal contient l'acteur, l'action, le type et l'identifiant de ressource, le périmètre, l'horodatage, le résultat et un identifiant de corrélation. Il ne contient jamais de mot de passe, jeton, code OTP, contenu intégral de dossier ou URL signée.

## 9. État des points connus

- Protection contre les mots de passe compromis désactivée sur le projet Supabase actuellement actif.
- Six fonctions `SECURITY DEFINER` du projet actif sont exécutables par `authenticated`; elles doivent être examinées individuellement. Ne pas révoquer leurs droits en bloc : certaines servent à V16/EG2026.
- Deux Edge Functions actives du projet existant avaient un CORS générique `*`; la configuration V17 devra utiliser une liste d'origines exacte.
- Le projet actif contient des données V16 et EG2026 : il ne doit pas devenir le stockage de nouveaux dossiers V17.

Ces points concernent le projet existant; ils ne prouvent pas qu'un accès non autorisé a eu lieu.

## 10. Conditions de mise en service

1. Projet Supabase V17 isolé et coût/organisation approuvés.
2. Configuration Auth : confirmation d'adresse, récupération, protection des mots de passe compromis, MFA, limites de débit et URLs autorisées.
3. Comptes nominatifs et matrice rôles-affectations approuvée.
4. Schéma minimal et politiques RLS relus, testés et audités.
5. Tests d'accès croisés négatifs réussis pour les huit communautés.
6. Tests MFA, révocation, récupération, expiration de session et changement d'affectation réussis.
7. Storage privé, journaux et tests de téléchargement/export validés.
8. Revue indépendante des règles et test de sécurité avant tout import de données réelles.

**Aucune migration n'est appliquée et aucune fonction n'est déployée par ce document.**
