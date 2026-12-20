# Confidentialité et sécurité

## Données collectées

| Collecté | Jamais collecté |
|---|---|
| Identifiant visiteur **aléatoire** (stocké dans le navigateur du visiteur) | adresse IP (utilisée en mémoire pour la limitation de débit, jamais stockée) |
| Identifiant de session aléatoire | User-Agent brut (seuls navigateur / OS / type d'appareil sont conservés) |
| Type et nom d'événement, chemin de page **sans paramètres** | contenu des formulaires, mots de passe |
| Domaine du site référent, paramètres `utm_*` | URL complète du référent |
| Langue du navigateur, largeur d'écran (→ type d'appareil) | empreinte (fingerprinting) : canvas, polices, plugins… |
| Propriétés non sensibles que **vous** choisissez d'envoyer | cookies (le SDK n'en dépose aucun) |

Filtrage automatique côté serveur :
- clés de propriétés sensibles supprimées (`email`, `password`, `phone`, `name`, `address`, `token`, `card`, `iban`, `birth`, `ip`, `lat/lon`…) ;
- valeurs ressemblant à un e-mail, un numéro de téléphone international ou un numéro de carte (contrôle de Luhn) remplacées par `[filtré]`, y compris dans les noms d'événements et les chemins ;
- `user_id` refusé s'il contient `@` ou si le projet n'autorise pas les identifiants utilisateur ;
- les rejets sont journalisés avec leur seul type/nom, jamais leurs propriétés.

## Consentement

- `data-require-consent="true"` / `requireConsent: true` : rien n'est envoyé ni écrit sur l'appareil avant `AnalyticsHub.consent(true)`.
- `AnalyticsHub.consent(false)` : arrête la collecte et efface l'identifiant, la session et la file locale.
- Do Not Track et Global Privacy Control respectés par défaut.

Les obligations (information, consentement, base légale, registre…) dépendent de votre situation et de votre juridiction ; une mesure d'audience peut dans certains cas être exemptée de consentement si elle reste strictement limitée. Analytics Hub fournit les mécanismes ; l'analyse juridique vous appartient.

## Conservation et suppression

- Durée de conservation **par projet** (Paramètres du projet : 30 jours à 5 ans, ou illimitée ; 13 mois par défaut). Application automatique toutes les heures, en gardant les agrégats cohérents.
- **Demandes de suppression** : Paramètres du projet → Demandes de suppression (identifiant visiteur `ah_vid` ou pseudonyme utilisateur), ou depuis la fiche d'un visiteur (onglet Utilisateurs). Événements, sessions, compteurs et agrégats sont mis à jour. Seule une **empreinte** de l'identifiant est conservée dans l'historique des demandes.
- Option par projet : désactiver les statistiques par visiteur.
- Suppression d'un projet : toutes ses données sont supprimées (confirmation par saisie du nom).

## Sécurité de l'application

- **Isolation réseau** : dashboard et API d'administration sur `127.0.0.1` uniquement ; collecteur sur un port séparé, sans aucune route de lecture ni d'administration.
- **Protection DNS rebinding** : le dashboard refuse tout en-tête `Host` qui n'est pas `127.0.0.1`, `localhost` ou un hôte explicitement autorisé.
- **Authentification** : mots de passe hachés avec scrypt (sel aléatoire) ; session par cookie `HttpOnly`, `SameSite=Strict`, jeton stocké haché ; verrouillage 15 min après 10 échecs ; limitation des tentatives par IP ; temps de réponse uniforme pour les e-mails inconnus.
- **CSRF** : toute requête de modification exige l'en-tête `X-AH-Request: 1` et une origine identique.
- **Contrôle d'accès** : rôles propriétaire / administrateur / lecteur ; chaque requête vérifie que le projet appartient au compte de l'utilisateur (isolation stricte entre comptes, testée).
- **En-têtes** : CSP stricte (`script-src 'self'`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`.
- **Clés de collecte** : publiques (envoi uniquement, révocables, rotation possible) ; secrètes affichées une seule fois, stockées sous forme d'empreinte SHA-256. **Aucun secret serveur n'est présent dans le code du dashboard ni du SDK.**
- **Collecteur** : taille de requête et de lot limitées, limitation de débit par IP et par clé, origines autorisées par projet, validation stricte de chaque champ, filtrage des robots, délais d'expiration des connexions lentes.
- **Exports** : neutralisation des formules dans les CSV (`=`, `+`, `-`, `@` en début de cellule).
- **Journal d'audit** : connexions, échecs, créations/suppressions de projets, clés, exports, suppressions de données, sauvegardes, paramètres.

## Limites à connaître

- Une clé publique est visible dans le code de vos pages : n'importe qui peut envoyer de faux événements avec, depuis un script (l'en-tête Origin ne protège que contre l'usage depuis un autre site dans un navigateur). C'est le cas de tous les outils d'analytics côté client ; la limitation de débit borne l'impact, et vous pouvez révoquer la clé.
- La base SQLite n'est pas chiffrée : protégez votre session Windows et chiffrez le disque (BitLocker) si l'ordinateur peut être volé. Les sauvegardes contiennent les mêmes données.
- Le trafic local (navigateur ↔ 127.0.0.1) n'est pas chiffré, ce qui est normal pour la boucle locale ; ne publiez jamais le port 8787.
