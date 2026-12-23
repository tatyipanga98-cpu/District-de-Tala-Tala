# V17 — Recette de sécurité Auth / RLS

**Statut : plan de tests, à exécuter sur l'environnement V17 isolé uniquement.**

## Comptes de test

Créer des comptes fictifs distincts : un RD, un SRD, un C.O, deux RC affectés à deux communautés différentes, deux responsables de commission, un adjoint de commission, un administrateur technique et un utilisateur désactivé. Aucun compte réel ne doit servir aux tests négatifs.

## Authentification et sessions

- Connexion valide et invalide; messages qui ne révèlent pas si une adresse existe.
- Confirmation d'adresse obligatoire selon le paramétrage retenu.
- Refus des mots de passe compromis/faibles.
- Limitation de débit et temporisation après échecs répétés.
- Récupération par lien unique, expiration et usage unique.
- MFA TOTP obligatoire pour les rôles sensibles; refus si MFA non satisfait.
- Déconnexion, expiration, révocation administrative et révocation après désactivation.
- Changement de rôle/communauté : ancienne session/anciens claims ne doivent pas conserver l'ancien périmètre.
- Redirection vers une URL non autorisée refusée.

## Isolation des communautés

Pour chaque table de dossiers, exécuter les tests avec RC-A et RC-B :
- RC-A lit ses propres lignes : autorisé.
- RC-A lit les lignes de B via identifiant deviné : zéro ligne ou 403.
- RC-A modifie le `community_id` d'une ligne vers B : refus.
- RC-A crée une ligne directement dans B : refus.
- RC-A appelle RPC avec l'identifiant d'une ligne B : refus.
- RC-A récupère un fichier Storage de B : refus.
- Un filtre ou paramètre client ne peut élargir le périmètre.

## Dossiers sensibles

- Un utilisateur sans autorisation ne lit pas le dossier familial.
- Une relation familiale ne donne pas automatiquement accès à toutes les données de la personne associée.
- Un RC n'accède pas aux notes pastorales par défaut.
- RD, SRD, C.O et administrateur technique n'obtiennent pas d'accès pastoral global par leur seul rôle.
- Les exports et téléchargements exigent le même contrôle d'accès que la lecture.
- Aucune donnée sensible n'apparaît dans les journaux, les erreurs, le cache navigateur ou le stockage local.

## Commissions et autorités

- Un responsable de commission voit uniquement son périmètre.
- Un responsable de commission transmet un rapport au RD, SRD et C.O selon le circuit validé.
- Le RC ne reçoit pas automatiquement les rapports internes de commission.
- Les rôles RD, SRD, C.O ne sont pas assimilés entre eux par une règle générique.

## Journal et administration

- Création, invitation, désactivation, changement de rôle, reset, MFA, export et refus d'accès sont journalisés.
- Un utilisateur ordinaire ne peut ni modifier ni effacer les journaux.
- Les journaux ne contiennent aucun secret ou contenu intégral de dossier.
- Un administrateur technique ne peut pas s'auto-attribuer un rôle fonctionnel ou un périmètre sans procédure privilégiée et trace d'audit.

## Critères de passage

- 100 % des tests d'accès croisés négatifs passent.
- Aucun test de fuite de session/cache ne passe.
- Aucune clé secrète/service_role n'est présente dans le bundle navigateur, les commits ou les variables publiques.
- Les politiques RLS, privilèges SQL, fonctions RPC et Storage sont audités.
- Les résultats sont consignés avec environnement, commit, date, compte de test et preuve non sensible.

Tout échec d'un test d'isolation bloque la mise en production et l'import de données réelles.
