# API HTTP de collecte

Point d'entrée unique, servi par le **collecteur** (port 8788 par défaut, ou votre URL publique) :

```
POST /collect
```

Alias : `/api/collect`, `/e`. Autres routes du collecteur : `GET /sdk.js`, `GET /health`. Le collecteur ne propose aucune route de lecture.

## Authentification

| Clé | Où | Comment l'envoyer | Usage |
|---|---|---|---|
| Publique `pk_…` | code des pages, apps, jeux (visible de tous) | champ `key` du corps, en-tête `X-AH-Key`, ou `?k=` | soumise aux **origines autorisées** du projet |
| Secrète `sk_…` | serveur uniquement | `Authorization: Bearer sk_…` | pas de contrôle d'origine ; événements jusqu'à 90 jours d'ancienneté ; pas de filtrage des robots |

Les clés se créent, se renouvellent (rotation) et se révoquent dans l'écran Intégration. La clé secrète n'est affichée **qu'une fois** ; seule son empreinte SHA-256 est stockée.

## Corps de la requête

`Content-Type: application/json` ou `text/plain` (contenu JSON dans les deux cas). Taille max. 256 Ko, 200 événements par requête.

```json
{
  "key": "pk_…",
  "sent_at": 1767225600000,
  "events": [
    {
      "event_id": "0f8c2a7e9b1d4c6e8a2b",
      "type": "pageview",
      "path": "/produits/sacs",
      "ts": 1767225590000,
      "visitor_id": "a1b2c3d4e5f6a7b8",
      "session_id": "s9t8u7v6w5x4",
      "context": { "referrer": "https://www.google.fr/", "utm": { "source": "newsletter", "medium": "email", "campaign": "soldes" }, "screen_width": 1440, "lang": "fr-FR" }
    }
  ]
}
```

On peut aussi envoyer directement un tableau d'événements, ou un événement seul (avec la clé en en-tête).

## Champs d'un événement

| Champ | Obligatoire | Format |
|---|---|---|
| `type` | oui | `pageview`, `screen_view`, `click`, `link_click`, `form_start`, `form_submit`, `download`, `error`, `custom`, `performance`, `game_metric`, `engagement` |
| `name` | oui sauf `pageview` | texte, 120 car. (pour `pageview` : le chemin) |
| `event_id` | fortement recommandé | 8–80 car. `[A-Za-z0-9_.:-]` — **clé de déduplication** ; à conserver lors d'un renvoi. Absent : un identifiant est généré mais la déduplication est impossible |
| `ts` | non (défaut : réception) | ms depuis epoch ou ISO 8601 |
| `visitor_id` | pour les statistiques de visiteurs | 8–64 car. `[A-Za-z0-9_-]`, aléatoire, stable par appareil |
| `session_id` | pour les sessions | 8–64 car., nouvelle valeur après 30 min d'inactivité ; exige `visitor_id` |
| `path` ou `url` | non | chemin ; la query string est supprimée (sauf extraction des `utm_*` depuis `url`) |
| `category` | non | 60 car. |
| `value` | non | nombre (montant, score, ms, fps…) |
| `props` | non | objet plat, 25 clés, valeurs texte/nombre/booléen/null |
| `user_id` | non | pseudonyme 8–64 car., accepté seulement si le projet l'autorise ; jamais d'e-mail |
| `context` | non, 1er événement de session | `referrer`, `utm` {source, medium, campaign}, `screen_width`, `lang` |

## Horodatage et horloge

Si `sent_at` (horloge de l'appareil au moment de l'envoi) est fourni et diffère de plus de 2 s de l'heure du serveur, tous les `ts` du lot sont corrigés de cet écart. Rejets : `ts` de plus de 5 min dans le futur, ou plus ancien que 7 jours (clé publique) / 90 jours (clé secrète).

## Réponse

```json
{ "ok": true, "accepted": 3, "duplicates": 1, "rejected": 1, "filtered": 0,
  "errors": [ { "index": 4, "reason": "invalid_type" } ] }
```

| HTTP | Signification | Que faire |
|---|---|---|
| 200 | lot traité (voir le détail par événement) | retirer le lot de la file |
| 400 | JSON invalide, aucun événement | corriger, ne pas renvoyer tel quel |
| 401 | `invalid_key` / `key_revoked` | changer de clé |
| 403 | `origin_not_allowed` / `project_archived` | vérifier les origines / restaurer le projet |
| 413 | corps ou lot trop volumineux | découper |
| 429 | limitation de débit (`Retry-After`) | réessayer plus tard |
| 5xx / réseau | indisponible | réessayer plus tard avec les **mêmes** `event_id` |

Motifs de rejet d'un événement : `invalid_type`, `invalid_event_id`, `invalid_visitor_id`, `invalid_session_id`, `session_without_visitor`, `invalid_timestamp`, `timestamp_too_old`, `timestamp_in_future`, `missing_name`, `invalid_value`, `not_an_object`, `undeclared_custom_event`. Ils apparaissent dans Intégration → Derniers rejets.

## Exemples

Serveur Node.js (clé secrète) :

```js
await fetch('https://collect.mon-domaine.fr/collect', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.AH_SECRET_KEY}` },
  body: JSON.stringify({
    sent_at: Date.now(),
    events: [{ event_id: `order-${order.id}`, type: 'custom', name: 'purchase_completed', category: 'ecommerce',
               value: order.total, visitor_id: order.visitorId, session_id: order.sessionId, props: { currency: 'EUR' } }],
  }),
});
```

`event_id: order-<id>` garantit qu'une commande n'est comptée qu'une seule fois, même si votre webhook est rejoué.

## API d'administration

Le dashboard utilise une API JSON (`/api/…` sur le port 8787) protégée par session (cookie `HttpOnly`, `SameSite=Strict`), en-tête anti-CSRF `X-AH-Request: 1` et vérification de l'en-tête `Host`. Elle n'est pas conçue pour être exposée hors de votre ordinateur. Principales routes : `/api/projects`, `/api/projects/:id/stats/:rapport` (`overview`, `users`, `traffic`, `interactions`, `realtime`, `acquisition`, `content`, `retention`, `conversions`, `performance`), `/api/dashboard`, `/api/projects/:id/export`, `/api/export`, `/api/stream` (SSE).
