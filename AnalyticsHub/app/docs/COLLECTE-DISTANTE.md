# Collecte depuis des projets en ligne

## Le problème

Votre dashboard tourne sur votre ordinateur. Vos sites et jeux sont hébergés sur Internet et consultés par des visiteurs sur **leurs** appareils.

- Une page d'un site distant qui envoie vers `http://127.0.0.1:8788` contacte **l'ordinateur du visiteur**, pas le vôtre. Cela ne peut pas fonctionner.
- Votre ordinateur n'a en général pas d'adresse publique joignable (box, NAT, pare-feu, IP qui change).
- Un site en HTTPS ne peut envoyer qu'à une adresse HTTPS (contenu mixte bloqué par les navigateurs).
- Chrome applique en plus les règles « Private Network Access / Local Network Access » aux requêtes d'un site public vers une adresse privée. Le collecteur répond à la pré-requête correspondante, mais cela ne concerne que **votre propre navigateur**, pas vos visiteurs.

**Conséquence : pour recevoir les événements des visiteurs, le collecteur doit être joignable via une URL publique en HTTPS.**

## Ce qu'Analytics Hub expose — et ce qu'il n'expose jamais

L'application ouvre **deux ports séparés** :

| Port | Rôle | À publier ? |
|---|---|---|
| 8787 | dashboard + API d'administration | **Jamais.** Lié à 127.0.0.1, refuse tout en-tête Host non local |
| 8788 | collecteur : `POST /collect`, `GET /sdk.js`, `GET /health` | Oui, via un tunnel |

Le collecteur ne contient aucune route d'administration, aucune lecture de données, aucun secret. Ses protections : clés publiques révocables, liste d'origines autorisées par projet, limitation de débit par IP et par clé, taille maximale des requêtes (256 Ko, 200 événements), validation stricte et filtrage des données personnelles, filtrage des robots.

## Solution recommandée : un tunnel HTTPS gratuit

Un tunnel crée une connexion **sortante** depuis votre ordinateur vers un service qui vous attribue une URL HTTPS publique. Aucun port à ouvrir sur la box, pas d'hébergement à payer.

### Option A — Cloudflare Tunnel rapide (sans compte, pour essayer)

```
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://127.0.0.1:8788
```

(ou double-clic sur `scripts\tunnel.cmd`)

Une URL du type `https://mots-aleatoires.trycloudflare.com` s'affiche. Collez-la dans **Paramètres → Collecte distante → URL publique** puis cliquez sur « Tester depuis Internet ». Les codes d'intégration utilisent automatiquement cette URL.

Compromis : **l'URL change à chaque lancement**, il faut alors mettre à jour le code de vos sites. Réservé aux essais.

### Option B — URL fixe avec Cloudflare Tunnel nommé (compte gratuit + nom de domaine)

```
cloudflared tunnel login
cloudflared tunnel create analytics-hub
cloudflared tunnel route dns analytics-hub collect.mon-domaine.fr
cloudflared tunnel run --url http://127.0.0.1:8788 analytics-hub
```

Puis installez-le comme service Windows (`cloudflared service install`) pour qu'il démarre avec l'ordinateur. URL publique : `https://collect.mon-domaine.fr`.

### Option C — Tailscale Funnel (compte gratuit, URL fixe sans nom de domaine)

```
tailscale funnel --bg 8788
```

URL publique : `https://votre-machine.votre-tailnet.ts.net`.

### Réglages après la mise en place du tunnel

1. Paramètres → Collecte distante : URL publique + « Tester depuis Internet ».
2. Pour chaque projet : Paramètres du projet → **Origines autorisées** (ex. `https://mon-site.fr`). Une autre page ne pourra plus utiliser votre clé publique depuis un navigateur.
3. Mettez à jour le code d'intégration de vos sites (Intégration → copier le code).
4. Recommandé : démarrage automatique d'Analytics Hub et du tunnel avec Windows.

La limitation de débit utilise l'IP réelle du visiteur transmise par le tunnel (`CF-Connecting-IP` / `X-Forwarded-For`) ; ces en-têtes ne sont pris en compte que pour les connexions qui arrivent par la boucle locale, c'est-à-dire par le tunnel.

## Quand votre ordinateur est éteint

Avec un tunnel, la collecte s'arrête quand l'ordinateur ou l'application est arrêté. Ce qui se passe alors :

1. Le SDK met chaque événement dans une **file locale** (localStorage du visiteur, 500 événements max., 7 jours max.).
2. Les envois échouent, le SDK réessaie avec un délai croissant (2 s, 4 s, … jusqu'à 5 min) tant que la page est ouverte.
3. Si le visiteur **revient plus tard** sur le site alors que le collecteur est joignable, la file est envoyée. Chaque événement garde son horodatage d'origine et son identifiant unique : les doublons sont ignorés.
4. Les visiteurs qui ne reviennent pas : leurs événements sont perdus. **Analytics Hub ne prétend jamais les avoir collectés**, et les périodes sans collecte apparaissent vides.

## Alternative : le relais facultatif (collecte continue)

Si vous voulez une collecte continue sans laisser votre ordinateur allumé, sans pour autant confier vos statistiques à un service d'analytics :

- `relay/relay-server.js` est un petit serveur Node.js **sans dépendance** à faire tourner sur une machine toujours allumée : Raspberry Pi, NAS, petit serveur domestique, VM gratuite d'un hébergeur…
- Il **ne fait que stocker** temporairement les lots reçus (30 jours max.). Il ne valide pas les clés, ne calcule rien et ne donne accès à aucune statistique.
- Analytics Hub, sur votre ordinateur, récupère les lots au démarrage puis toutes les 5 minutes (`/pull`, protégé par un jeton), les **valide** comme s'ils arrivaient directement (clé, origine, format, données personnelles), les importe, puis les fait supprimer du relais (`/ack`).

```
RELAY_TOKEN=un-long-jeton-aleatoire-de-32-caracteres RELAY_PORT=8790 node relay/relay-server.js
```

Placez-le derrière HTTPS (reverse proxy Caddy/nginx, ou un tunnel sur cette machine), puis :
- Paramètres → Collecte distante → Relais : URL + jeton ;
- dans vos sites, utilisez l'URL du relais : `<script src="https://relais.mon-domaine.fr/sdk.js" data-key="pk_…" data-endpoint="https://relais.mon-domaine.fr/collect">`.

Compromis du relais :
- il faut une machine allumée en permanence (c'est le principe) ;
- les données brutes (y compris le User-Agent, nécessaire pour le type d'appareil) transitent et restent quelques minutes à quelques jours sur cette machine, jusqu'à l'import ;
- le temps réel du dashboard affiche ces événements au moment de l'import, horodatés à leur date réelle ;
- l'origine autorisée est vérifiée à l'import et non à la réception : un abus éventuel occupe de la place sur le relais (limité par `RELAY_MAX_BATCHES` et la limitation de débit par IP).

## Réseau local uniquement

Pour des projets consultés seulement chez vous (jeu testé sur un téléphone, intranet) : mettez `"collectorHost": "0.0.0.0"` dans `data\config.json` et utilisez `http://IP-DE-VOTRE-PC:8788`. Inutile de passer par Internet ; une page servie en HTTPS reste toutefois bloquée vers une adresse HTTP.
