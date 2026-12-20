# Intégrer un site, une application ou un jeu

> Ajouter un projet dans le dashboard **ne suffit pas** à connaître ses visiteurs. Les données n'existent que si le projet les **envoie** au collecteur : via le SDK JavaScript, via l'API HTTP, ou via le relais. L'écran **Intégration** de chaque projet fournit le code prêt à copier (clé et adresse déjà remplies) et un panneau qui affiche en direct chaque événement reçu.

## 1. Créer le projet

Mes projets → **Nouveau projet** : nom, type (site web, application web, application mobile, jeu web, jeu multijoueur, API), URL, icône. Une **clé publique** (`pk_…`) est créée automatiquement.

## 2. Choisir l'adresse du collecteur

| Cas | Adresse |
|---|---|
| Pages ouvertes sur cet ordinateur (développement, tests) | `http://127.0.0.1:8788` |
| Site / jeu hébergé sur Internet | URL publique HTTPS du tunnel ou du relais — voir [COLLECTE-DISTANTE.md](COLLECTE-DISTANTE.md) |

## 3. Site web : une balise

Dans le `<head>` de chaque page :

```html
<script defer src="https://VOTRE-COLLECTEUR/sdk.js"
        data-key="pk_VOTRE_CLE"
        data-endpoint="https://VOTRE-COLLECTEUR/collect"></script>
```

Capturé automatiquement, sans autre code :

| Événement | Type | Détail |
|---|---|---|
| Page vue | `pageview` | chemin sans paramètres d'URL ; navigations SPA (history API, routes `#/…`) |
| Clic sur bouton / élément `[data-ah-event]` | `click` | libellé : `data-ah-event`, `aria-label`, `title`, `#id`, sinon texte visible (40 car.) |
| Lien cliqué | `link_click` | domaine + chemin, interne ou sortant |
| Téléchargement | `download` | liens `download` ou extensions pdf, zip, docx, xlsx, mp4… |
| Formulaire commencé / envoyé | `form_start` / `form_submit` | **nom** du formulaire uniquement (`data-ah-form`, `id`, `name`) — jamais les valeurs |
| Erreur JavaScript | `error` (`js`) | message + fichier/ligne ; 10 max. par page, dédupliquées |
| Chargement de page, LCP, CLS | `performance` | Navigation Timing et Web Vitals |
| Temps d'engagement | `engagement` | temps visible de la page, envoyé à la sortie |

Options de la balise : `data-auto-clicks="false"`, `data-auto-forms="false"`, `data-auto-pageviews="false"`, `data-spa="false"`, `data-require-consent="true"`, `data-debug="true"`.

Ignorer une zone : `data-ah-ignore` sur n'importe quel élément parent.
Propriétés sur un bouton : `data-ah-prop-produit="chaussures"`.

## 4. Application web (SPA) : initialisation en JavaScript

```js
AnalyticsHub.init({
  key: 'pk_VOTRE_CLE',
  endpoint: 'https://VOTRE-COLLECTEUR/collect',
  spa: true,
  requireConsent: false,
  clickText: true,      // false : n'utilise jamais le texte des boutons (libellés data-ah-event / id seulement)
  batchSize: 20,        // événements par envoi
  flushInterval: 4000,  // ms
  maxQueue: 500,        // taille max. de la file locale
  maxAgeDays: 7,        // ancienneté max. d'un événement en file
});

AnalyticsHub.track('export_clicked', { format: 'pdf' }, { category: 'outils', value: 1 });
AnalyticsHub.pageview('/chemin/virtuel');
AnalyticsHub.screen('Paramètres');
AnalyticsHub.error('Échec de synchronisation', { code: 'E42' });
AnalyticsHub.identify('u_7f3a9c21');   // pseudonyme uniquement, à autoriser dans le projet
AnalyticsHub.flush();
AnalyticsHub.queueSize();
```

### Événements personnalisés

- Nom : 1 à 120 caractères ; catégorie : 60 caractères.
- Propriétés : 25 max., valeurs texte (200 car.), nombre, booléen ou null ; objets imbriqués ignorés.
- **Jamais de donnée personnelle** : clés du type `email`, `password`, `phone`, `name`, `address`, `token`, `card`… sont supprimées par le collecteur ; les valeurs ressemblant à un e-mail, un téléphone ou un numéro de carte sont remplacées par `[filtré]`.
- Facultatif : déclarez vos événements (onglet Clics et interactions) avec leurs propriétés autorisées. En **mode strict**, les événements personnalisés non déclarés sont refusés.

### Conversions fiables

Envoyez l'événement de conversion **après la confirmation réelle** (réponse de votre serveur de paiement, compte créé…), pas au clic :

```js
const r = await fetch('/api/checkout', { method: 'POST', body });
if (r.ok) AnalyticsHub.track('purchase_completed', { currency: 'EUR' }, { category: 'ecommerce', value: total });
```

Mieux encore pour un paiement : envoyez la conversion depuis votre serveur avec l'API HTTP et une clé secrète.

## 5. Jeu web (Three.js, Canvas, Babylon…)

```js
AnalyticsHub.init({ key: 'pk_…', endpoint: 'https://…/collect', autoClicks: false });

renderer.setAnimationLoop((t) => {
  AnalyticsHub.game.frame(t);   // FPS moyen + temps de frame p95, agrégés toutes les 10 s
  renderer.render(scene, camera);
});

AnalyticsHub.game.scene('Niveau 3');                       // onglet « Écrans et scènes »
AnalyticsHub.game.level('niveau-3', 'start');
AnalyticsHub.game.level('niveau-3', 'complete', { score: 4200 });
AnalyticsHub.game.level('niveau-3', 'fail');
AnalyticsHub.game.ping(42);                                 // après chaque aller-retour réseau mesuré
AnalyticsHub.game.latency(80);
AnalyticsHub.game.disconnect('socket_closed');
AnalyticsHub.metric('draw_calls', 132);                     // toute autre mesure technique
```

Les mesures sont agrégées côté client : un jeu à 60 FPS n'envoie pas 60 événements par seconde mais 2 à 4 mesures toutes les 10 s. Les images ne sont pas comptées pendant que l'onglet est masqué.

Exemple complet : `examples/threejs-game/index.html` (ouvrez-le depuis l'écran Intégration du projet ou `http://127.0.0.1:8787/examples/threejs-game/index.html?key=pk_…`).

**Jeu multijoueur** : le client utilise le SDK ; le serveur de jeu peut envoyer ses propres événements (parties, matchmaking, déconnexions côté serveur) via l'API HTTP avec une **clé secrète**.

## 6. Application mobile ou service : API HTTP

Voir [API.md](API.md). Règles essentielles :
- générez un `visitor_id` aléatoire au premier lancement et conservez-le ;
- renouvelez le `session_id` après 30 minutes d'inactivité ;
- donnez à chaque événement un `event_id` unique et **conservez-le en cas de renvoi** ;
- gardez les envois échoués dans une file locale et renvoyez-les plus tard.

## 7. Vérifier

Intégration → **Vérifier la réception** : chaque événement accepté s'affiche instantanément ; les compteurs du jour (acceptés, doublons, rejetés) et les **derniers rejets avec leur motif** aident à corriger une intégration. Le bouton « Ouvrir la page de test locale » ouvre `examples/website/` déjà configurée avec la clé du projet.

## 8. Consentement

Si votre site exige un consentement préalable pour la mesure d'audience :

```html
<script defer src="…/sdk.js" data-key="pk_…" data-endpoint="…" data-require-consent="true"></script>
<script>
  // dans votre bandeau, après acceptation :
  AnalyticsHub.consent(true);
  // refus ou retrait : supprime l'identifiant et la file locale
  AnalyticsHub.consent(false);
</script>
```

Avant consentement : **aucun envoi, aucune écriture** dans le stockage du navigateur. Le SDK respecte aussi Do Not Track et Global Privacy Control (désactivable avec `respectDoNotTrack: false` si votre analyse juridique le permet).

## 9. Fiabilité de l'envoi

- Envoi par lots (`fetch` keepalive, `Content-Type: text/plain` pour éviter une pré-requête CORS) ; `sendBeacon` à la fermeture de la page.
- File persistante (localStorage) partagée entre onglets ; renvoi au chargement suivant, au retour du réseau (`online`) et avec un délai croissant en cas d'échec (jusqu'à 5 min).
- Réponse 4xx (clé invalide, origine refusée…) : le lot est abandonné et un avertissement s'affiche dans la console. Réponse 429/5xx ou réseau : le lot est conservé.
- Horodatage client + `sent_at` : le serveur corrige un décalage d'horloge de l'appareil.
- Déduplication serveur par `(projet, event_id)` : un lot renvoyé deux fois n'est compté qu'une fois.
