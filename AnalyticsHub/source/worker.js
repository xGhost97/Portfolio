// Le serveur d'Analytics Hub, tel quel, dans un Web Worker : mêmes routes, mêmes requêtes SQL, même collecteur.
// Seuls les modules de Node.js sont remplacés (dossier node/). Rien ne quitte le navigateur.
import { createApp } from 'ah:server/app.js';
import { loadConfig } from 'ah:server/config.js';
import { generateDemo } from 'ah:server/demo.js';
import { chargerSqlite } from './node/sqlite.js';
import { serveurs, repondre } from './node/http.js';

const JOURS = 60;
const flux = new Map();
let app = null;
let compteId = 0;
let dernierAvis = 0;
let cookie = '';

async function demarrer() {
  const version = new URL(self.location.href).search;
  await chargerSqlite(new URL('./sqlite3.wasm' + version, self.location.href).href);
  // À partir d'ici, plus aucun accès au réseau.
  self.fetch = () => Promise.reject(Object.assign(new Error('réseau coupé'), { cause: { code: 'désactivé dans la démo' } }));

  const cfg = loadConfig({ dataDir: '/Mémoire du navigateur (démo)', dbPath: ':memory:' });
  app = createApp(cfg);
  await app.start({ maintenance: false });

  const compte = await admin({
    method: 'POST',
    url: '/api/setup',
    body: JSON.stringify({ email: 'visiteur@demo.invalid', name: 'Visiteur', accountName: 'Compte de démonstration', password: self.crypto.randomUUID() }),
  });
  cookie = compte.headers['set-cookie'].toString().split(';')[0];

  compteId = app.db.get('SELECT id FROM accounts').id;
  const t0 = performance.now();
  const projets = app.db.tx(() => generateDemo(app.db, app.ctx.ingestor, compteId, { days: JOURS, scale: 0.4 }));
  const { key_value: cle } = app.db.get("SELECT key_value FROM collection_keys WHERE project_id = ? AND kind = 'public'", projets[0].id);
  return { projet: projets[0].id, cle, evenements: projets.reduce((n, p) => n + p.events, 0), duree: Math.round(performance.now() - t0) };
}

function admin(requete, surFlux) {
  const headers = { ...requete.headers, host: `127.0.0.1:${serveurs[0].port}`, 'x-ah-request': '1', cookie };
  return repondre(serveurs[0], { ...requete, headers }, surFlux);
}

const pret = demarrer();
pret.then(
  (infos) => self.postMessage({ type: 'pret', ...infos }),
  (err) => self.postMessage({ type: 'echec', message: String(err?.message || err) }),
);

self.onmessage = async ({ data }) => {
  await pret;
  const { id, type, requete } = data;
  if (type === 'fermer') {
    flux.get(id)?.();
    flux.delete(id);
    return;
  }
  const r = type === 'collecte' ? await repondre(serveurs[1], requete) : await admin(requete, (texte) => self.postMessage({ type: 'flux', id, texte }));
  if (r.fermer) flux.set(id, r.fermer);
  // L'état « reçoit des données » du projet suit les clics de la boutique.
  if (type === 'collecte' && r.status === 200 && Date.now() - dernierAvis > 3000) {
    dernierAvis = Date.now();
    app.ctx.hub.notify(compteId, 'projects', {});
  }
  self.postMessage({ type: 'reponse', id, status: r.status, headers: r.headers, body: r.body });
};
