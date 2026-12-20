# Installation, lancement et sauvegardes

Analytics Hub fonctionne **entièrement sur votre ordinateur** : un seul programme Node.js lance le dashboard, l'API, le collecteur et la base de données SQLite. Aucun compte cloud, aucun abonnement, aucune dépendance à télécharger pour l'exécution.

## Prérequis

- **Node.js 22.13 ou plus récent** (testé avec Node.js 24). Sous Windows : `winget install OpenJS.NodeJS.LTS` ou https://nodejs.org
- Un navigateur récent (Chrome, Edge, Firefox, Safari).

## Installation sous Windows

1. Placez le dossier `Analytics Hub` où vous voulez (ex. `Documents`).
2. Clic droit sur `scripts\installer.ps1` → **Exécuter avec PowerShell**. Le script :
   - vérifie Node.js (et propose de l'installer avec winget) ;
   - crée un raccourci **Analytics Hub** sur le Bureau et dans le menu Démarrer.
3. Pour démarrer automatiquement à l'ouverture de session (recommandé si vous collectez des sites en ligne) :

```
powershell -ExecutionPolicy Bypass -File scripts\installer.ps1 -Autostart
```

Pour retirer les raccourcis : `scripts\desinstaller.ps1` (les données ne sont pas supprimées).

## Lancement

- **Windows** : double-clic sur `Analytics Hub.cmd` (ou le raccourci). Une fenêtre de console reste ouverte : c'est le serveur. Le navigateur s'ouvre sur http://127.0.0.1:8787
- **macOS / Linux** : `./start.sh`
- **Ligne de commande** : `npm start`

Au premier lancement, créez le compte administrateur (stocké uniquement sur cet ordinateur).

Pour arrêter : fermez la fenêtre de console ou appuyez sur `Ctrl+C`. **Pendant l'arrêt, aucun événement n'est collecté.**

### Installer l'application (PWA)

Dans Chrome ou Edge, sur http://127.0.0.1:8787, cliquez sur l'icône « Installer » de la barre d'adresse. Analytics Hub s'ouvre alors dans sa propre fenêtre et reste consultable hors ligne (voir ci-dessous).

## Où sont mes données ?

Tout est dans le dossier `data\` du projet :

| Fichier | Contenu |
|---|---|
| `data\analytics-hub.db` | base SQLite (projets, événements, sessions, comptes…) |
| `data\analytics-hub.db-wal` | journal d'écriture SQLite (normal pendant le fonctionnement) |
| `data\backups\` | sauvegardes automatiques et manuelles |
| `data\config.json` | configuration facultative (voir plus bas) |

Les données persistent après fermeture et redémarrage. Changer d'emplacement : variable d'environnement `AH_DATA_DIR`.

## Sauvegardes

- **Automatiques** : une sauvegarde toutes les 24 h, les 7 dernières sont conservées (`auto-AAAAMMJJ-HHMMSS.db`).
- **Manuelles** : Paramètres → Sauvegardes → « Créer une sauvegarde », ou `scripts\sauvegarder.cmd`, ou `npm run cli -- backup`.
- La sauvegarde utilise `VACUUM INTO` de SQLite : copie cohérente même pendant que l'application reçoit des événements.
- **Copiez régulièrement `data\backups\` sur un autre support** (disque externe, clé USB, autre ordinateur) : une sauvegarde sur le même disque ne protège pas d'une panne de ce disque.

## Restauration

1. Arrêtez Analytics Hub.
2. Double-cliquez sur `scripts\restaurer.cmd` et choisissez le fichier, ou :

```
npm run cli -- restore data/backups/manual-20261016-101500.db
```

La base actuelle est d'abord copiée en `pre-restore-….db` (restauration annulable). Le fichier est vérifié (en-tête SQLite, `PRAGMA integrity_check`, tables attendues) avant remplacement. Les migrations sont appliquées automatiquement si la sauvegarde est plus ancienne que le code.

Vérifier une sauvegarde sans la restaurer : `npm run cli -- verify data/backups/xxx.db`

## Autres commandes

| Commande | Rôle |
|---|---|
| `npm run cli -- reset-password vous@exemple.fr` | nouveau mot de passe (ferme les sessions ouvertes) |
| `npm run cli -- create-account autre@exemple.fr` | compte supplémentaire totalement isolé |
| `npm run cli -- demo` | crée les projets de démonstration |
| `npm run cli -- stats` | résumé des projets |
| `npm test` | tests automatisés (API, calculs, sécurité, persistance, volumétrie) |
| `npm run test:e2e` | tests de bout en bout dans Chrome/Edge (interface, temps réel, hors ligne, mobile) |

## Configuration (`data\config.json`, facultatif)

```json
{
  "adminPort": 8787,
  "collectorPort": 8788,
  "collectorHost": "127.0.0.1",
  "autoBackup": { "enabled": true, "intervalHours": 24, "keep": 7 },
  "trustProxy": false
}
```

- `collectorHost: "0.0.0.0"` : rend le collecteur joignable depuis votre réseau local (ex. un jeu testé sur un téléphone en Wi-Fi). Le pare-feu Windows demandera une autorisation.
- Le dashboard reste sur `127.0.0.1`. Pour le consulter depuis un autre appareil du réseau, ajoutez `"adminHost": "0.0.0.0"` **et** `"extraAdminHosts": ["192.168.1.20:8787"]` (protection contre le DNS rebinding). Le mode hors ligne (service worker) n'est disponible que sur `localhost`/`127.0.0.1` ou en HTTPS.

## Fonctions locales et fonctions nécessitant Internet

| Entièrement local (sans Internet) | Nécessite Internet |
|---|---|
| Dashboard, tous les onglets, exports CSV/JSON | Réception d'événements de sites hébergés en ligne (via tunnel ou relais) |
| Collecte depuis des pages ouvertes sur cet ordinateur ou le réseau local | Test « URL publique » dans Paramètres |
| Sauvegardes, restauration, comptes, temps réel (SSE local) | Exemple Three.js avec rendu 3D (Three.js chargé depuis un CDN ; repli Canvas 2D hors ligne) |
| Consultation hors ligne des statistiques synchronisées | |

## Limites de l'architecture locale

- **Ordinateur éteint ou application fermée = pas de collecte.** Le SDK garde les événements jusqu'à 7 jours dans le navigateur du visiteur et ne les renvoie que **si ce visiteur revient** sur le site. Les visiteurs qui ne reviennent pas sont perdus pour cette période.
- Les statistiques ne couvrent donc que les périodes où le collecteur était joignable. Les graphiques montrent ces trous tels quels ; rien n'est extrapolé.
- Pour une collecte continue sans dépendre de votre ordinateur : le **relais facultatif** (voir [COLLECTE-DISTANTE.md](COLLECTE-DISTANTE.md)) sur une machine toujours allumée.
