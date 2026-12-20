// Relie l'interface d'Analytics Hub au serveur qui tourne dans le worker :
// les appels à /api/… et le flux temps réel ne passent pas par le réseau.
const version = new URL(document.currentScript.src).search;
const worker = new Worker('./worker.js' + version, { type: 'module' });
const attentes = new Map();
const flux = new Map();
let numero = 0;

// Premier passage : même thème que le portfolio.
try {
  if (!localStorage.getItem('ah.prefs')) {
    const theme = localStorage.getItem('theme') === 'light' ? 'light' : 'dark';
    localStorage.setItem('ah.prefs', JSON.stringify({ theme }));
    localStorage.setItem('ah.theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
  }
} catch {
  /* stockage indisponible */
}

const prevenir = (message) => window.parent !== window && window.parent.postMessage({ source: 'analytics-hub-demo', ...message }, location.origin);

worker.onmessage = ({ data }) => {
  if (data.type === 'reponse') {
    attentes.get(data.id)?.ok(data);
    attentes.delete(data.id);
  } else if (data.type === 'flux') flux.get(data.id)?.(data.texte);
  else if (data.type === 'echec') echec(data.message);
  else prevenir(data);
};
worker.onerror = (e) => echec(e.message || 'worker');

function echec(message) {
  console.error('[démo]', message);
  for (const { ko } of attentes.values()) ko(new TypeError('Démo indisponible'));
  attentes.clear();
  prevenir({ type: 'echec' });
}

const demander = (type, requete, id = ++numero) =>
  new Promise((ok, ko) => {
    attentes.set(id, { ok, ko });
    worker.postMessage({ type, id, requete });
  });

const fetchReseau = window.fetch.bind(window);
window.fetch = async (url, options = {}) => {
  if (!String(url).startsWith('/api/')) return fetchReseau(url, options);
  const headers = Object.fromEntries(Object.entries(options.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
  const r = await demander('api', { method: options.method || 'GET', url: String(url), headers, body: options.body });
  delete r.headers['set-cookie'];
  return new Response(r.body, { status: r.status, headers: r.headers });
};

// EventSource minimal : reçoit le texte SSE écrit par le serveur.
window.EventSource = class extends EventTarget {
  static CLOSED = 2;
  readyState = 0;
  constructor(url) {
    super();
    this.id = ++numero;
    flux.set(this.id, (texte) => this.lire(texte));
    demander('api', { method: 'GET', url, headers: {} }, this.id).then(() => {
      this.readyState = 1;
      this.dispatchEvent(new Event('open'));
    }, () => {});
  }
  lire(texte) {
    for (const bloc of texte.split('\n\n')) {
      const type = /^event: (.*)$/m.exec(bloc)?.[1];
      const data = /^data: (.*)$/m.exec(bloc)?.[1];
      if (type) this.dispatchEvent(new MessageEvent(type, { data }));
    }
  }
  close() {
    this.readyState = 2;
    flux.delete(this.id);
    worker.postMessage({ type: 'fermer', id: this.id });
  }
};

// Exports : le fichier est produit par le worker puis enregistré par le navigateur.
window.demoTelecharger = async (chemin) => {
  const r = await window.fetch(chemin);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') || '')?.[1] || 'export';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

// Événements envoyés par la boutique de test (panneau voisin ou autre onglet).
const canal = new BroadcastChannel('analytics-hub-demo');
canal.onmessage = async ({ data }) => {
  if (data.type !== 'collecte') return;
  const r = await demander('collecte', { method: 'POST', url: '/collect', headers: { 'user-agent': navigator.userAgent, origin: location.origin }, body: data.body });
  const body = await r.body.text();
  // Clé inconnue : l'envoi vise une démo ouverte dans un autre onglet.
  if (JSON.parse(body).error === 'invalid_key') return;
  canal.postMessage({ type: 'recu', id: data.id, status: r.status, body });
  if (r.status === 200) prevenir({ type: 'evenements', evenements: JSON.parse(data.body).events.map(({ type, name, path }) => ({ type, name, path })) });
};
