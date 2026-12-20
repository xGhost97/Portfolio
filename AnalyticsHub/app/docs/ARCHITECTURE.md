# Architecture technique

## Vue d'ensemble

```
 Sites / apps / jeux (navigateurs des visiteurs)          Votre ordinateur
 ┌──────────────────────────┐   HTTPS   ┌────────┐   ┌───────────────────────────────────────────┐
 │ SDK analytics-hub.js     │──────────▶│ Tunnel │──▶│ Collecteur :8788  POST /collect, /sdk.js  │
 │ file localStorage,       │           └────────┘   │   validation → ingestion (transaction)    │
 │ renvoi, event_id         │  (option) ┌────────┐   │        │                                  │
 └──────────────────────────┘──────────▶│ Relais │◀──│ import périodique /pull + /ack           │
                                         └────────┘   │        ▼                                  │
 Serveurs (clé secrète) ─────────────────────────────▶│   SQLite data/analytics-hub.db (WAL)      │
                                                      │        ▲            │ SSE                  │
                                                      │ Dashboard + API :8787 (127.0.0.1)         │
                                                      │        ▲                                  │
                                                      │ Navigateur : PWA, service worker,         │
                                                      │ IndexedDB (cache + file hors ligne)       │
                                                      └───────────────────────────────────────────┘
```

## Choix techniques

| Élément | Choix | Raison |
|---|---|---|
| Serveur | Node.js ≥ 22.13, modules natifs uniquement (`node:http`, `node:sqlite`, `node:crypto`) | aucune dépendance d'exécution, aucune compilation native : installation = Node.js |
| Base serveur | SQLite en mode WAL, un fichier | locale, transactionnelle, sauvegarde à chaud (`VACUUM INTO`), largement suffisante pour quelques millions d'événements par projet |
| Interface | JavaScript natif en modules ES, sans étape de build ; graphiques SVG maison | fonctionne hors ligne sans CDN, chargement rapide, maintenance simple |
| Temps réel | Server-Sent Events (`/api/stream`) | canal local unidirectionnel, reconnexion automatique du navigateur |
| Hors ligne | Service worker (interface) + IndexedDB (données et file de modifications) | consultation sans serveur ni réseau, avec date de fraîcheur |
| Tests | `node:test` + `playwright-core` piloté sur Chrome/Edge déjà installé | aucune dépendance lourde |

PostgreSQL n'a pas été retenu : il imposerait un service supplémentaire à installer et administrer, contraire à l'exigence « simple à lancer, entièrement local ». Le code d'accès aux données est isolé (`server/db.js`, `server/analytics.js`) si une migration devenait nécessaire pour de très gros volumes.

## Arborescence

```
server/
  index.js          point d'entrée (npm start)
  app.js            serveurs admin + collecteur, routage, sécurité, maintenance
  api.js            API d'administration (auth, projets, clés, rapports, exports, confidentialité…)
  collector.js      collecteur public (/collect, /sdk.js, /health)
  ingest.js         pipeline d'ingestion (déduplication, sessions, visiteurs, agrégats)
  analytics.js      calcul des rapports
  exports.js        CSV / JSON
  privacy.js        suppression, conservation
  backup.js         sauvegarde / restauration
  realtime.js       diffusion SSE
  relay-client.js   import depuis le relais
  demo.js           données de démonstration (projets marqués is_demo)
  cli.js            outils en ligne de commande
  migrations/       schéma versionné (001_init.sql…)
  lib/              http, sécurité, validation, classification
sdk/analytics-hub.js   SDK navigateur (25 Ko non minifié, 7,7 Ko compressé gzip, servi compressé)
public/                PWA (index.html, sw.js, js/, css/)
relay/relay-server.js  relais facultatif
examples/              page de test et jeu Three.js
tests/                 tests node:test + e2e
docs/                  documentation (affichée dans l'application)
```

## Modèle de données

| Table | Contenu |
|---|---|
| `accounts`, `users`, `auth_sessions` | comptes, utilisateurs (rôles), sessions de connexion (jetons hachés) |
| `projects` | projets (type, réglages JSON, `version` pour la concurrence optimiste, `is_demo`, statut) |
| `collection_keys` | clés publiques (en clair) et secrètes (empreinte), statut, dernière utilisation |
| `events` | événements bruts ; **index unique `(project_id, event_id)`** pour la déduplication |
| `sessions`, `visitors` | sessions et visiteurs pseudonymes, mis à jour à l'ingestion |
| `agg_hourly` | compteurs par heure × type × nom |
| `goals`, `event_definitions` | objectifs / entonnoirs, événements personnalisés déclarés |
| `saved_reports`, `preferences` | rapports enregistrés, préférences par utilisateur |
| `sync_history`, `idempotency_keys` | historique des synchronisations, rejeu idempotent des modifications hors ligne |
| `audit_log`, `ingest_stats`, `ingest_errors`, `deletion_requests` | traçabilité et diagnostic |
| `app_settings`, `relay_state` | URL publique, relais |

Migrations : fichiers `server/migrations/NNN_nom.sql` appliqués dans l'ordre au démarrage, chacun dans une transaction, tracés dans `schema_migrations`.

## Pipeline d'ingestion

1. Résolution de la clé (publique ou secrète), statut de la clé et du projet, contrôle d'origine.
2. Limitation de débit (IP, puis volume par clé), filtrage des robots.
3. Pour chaque événement : validation, assainissement, correction d'horloge via `sent_at`.
4. Dans **une transaction par lot** : `INSERT OR IGNORE` (doublon → compté comme tel, rien d'autre n'est modifié) ; agrégat horaire ; upsert session (début/fin, entrée/sortie par horodatage, contexte d'acquisition du premier événement — robuste aux arrivées dans le désordre) ; upsert visiteur ; compteurs du projet et statistiques d'ingestion.
5. Invalidation du cache des rapports du projet, diffusion SSE vers les dashboards ouverts.

Chaque événement est rattaché au projet de **la clé utilisée** : plusieurs projets peuvent envoyer simultanément sans mélange (testé).

## Mode hors ligne et synchronisation

- Le service worker met en cache l'interface (stratégie « réseau d'abord, cache en secours ») : l'application s'ouvre même serveur arrêté.
- Chaque réponse d'API est enregistrée dans IndexedDB avec sa date. Serveur injoignable → la vue est servie depuis IndexedDB avec un bandeau « Hors ligne — données du … ».
- Synchronisation automatique (toutes les ~20 min) et manuelle : télécharge le dashboard et les 9 onglets de chaque projet pour la période courante ; historique enregistré côté serveur.
- Modifications hors ligne (objectifs, définitions, paramètres de projet, préférences, rapports) : placées dans une file IndexedDB avec une **clé d'idempotence**, rejouées dans l'ordre à la reconnexion. Le serveur mémorise la réponse de chaque clé : un rejeu ne crée jamais de doublon. Conflit : la modification d'un projet porte sa `version` ; si le projet a changé entre-temps, le serveur répond 409, la version serveur est conservée et l'utilisateur est prévenu.
- Indicateur permanent dans la barre supérieure : En direct / Connecté / Hors ligne (avec âge du cache) / modifications en attente.

## Performances

- Index : `events(project_id, ts)`, `(project_id, type, ts)`, `(project_id, received_at)`, `(project_id, session_id, ts)`, `sessions(project_id, started_at)`, `visitors(project_id, first_seen)`.
- Compteurs et séries : agrégats horaires + bords exacts.
- Cache des rapports invalidé par projet à l'ingestion.
- Mesures (`tests/perf.test.js`, 300 000 événements / 30 jours, PC de développement) : ingestion ≈ 12 800 événements/s ; chaque rapport sur 30 jours entre 0,05 et 0,8 s (vue d’ensemble ≈ 0,1 s, trafic ≈ 0,8 s).

## Déploiement sur un serveur (optionnel)

L'application peut aussi tourner sur une machine toujours allumée (mini-PC, NAS, VPS) : copiez le dossier, `npm start` sous un gestionnaire de services (systemd, NSSM sous Windows), publiez **uniquement** le port du collecteur derrière HTTPS (Caddy/nginx), et accédez au dashboard via un tunnel SSH (`ssh -L 8787:127.0.0.1:8787 serveur`) ou un VPN (Tailscale). Ne publiez jamais le port 8787 sur Internet.
