// Construit le dossier ../app à partir du dépôt d'Analytics Hub (lu seulement, jamais modifié).
//   npm install && node build.mjs [chemin du dépôt]
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const ICI = import.meta.dirname;
const AH = path.resolve(process.argv[2] || path.join(ICI, '../../../Analytics Hub'));
const APP = path.join(ICI, '../app');
const lire = (p) => fs.readFileSync(path.join(AH, p), 'utf8');

// Retouches de l'interface. Le build s'arrête si l'une ne correspond plus au code d'origine.
const RETOUCHES = {
  'public/js/app.js': [
    ["  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});\n", ''],
    ['  scheduleAutoSync();\n}', '}'],
    ["src: '/icons/icon.svg'", "src: './icons/icon.svg'"],
    ["'Se déconnecter'", "'Réinitialiser la démo'"],
    ['export { route, emit };', 'window.demoActualiser = () => loadProjects().then(() => (renderProjectNav(), route()));'],
  ],
  'public/js/api.js': [["  const a = document.createElement('a');\n  a.href = path;\n  a.download = '';\n  document.body.appendChild(a);\n  a.click();\n  a.remove();", '  window.demoTelecharger(path);']],
  'public/js/idb.js': [["'analytics-hub'", "'analytics-hub-demo'"]],
  'public/js/pages/auth.js': [["src: '/icons/icon.svg'", "src: './icons/icon.svg'"]],
  // Recharger la page effacerait la démo : on réaffiche seulement la vue.
  'public/js/pages/project.js': [['location.reload()', 'window.demoActualiser()']],
  'public/js/pages/project-settings.js': [['location.reload()', 'window.demoActualiser()']],
  'public/js/pages/settings.js': [
    ["  ['demo', 'Démonstration'],\n", ''],
    ['    demoSection(admin),\n', ''],
  ],
  'public/js/pages/docs.js': [['fetch(`/docs/', 'fetch(`./docs/']],
  'public/js/pages/integration.js': [['`/examples/website/index.html?key=', '`../boutique.html?key=']],
  'public/css/app.css': [["url('/icons/icon.svg')", "url('./icons/icon.svg')"]],
  // Le SDK de la boutique ne partage ni identifiant ni file d'attente avec celui du portfolio (même domaine).
  'sdk/analytics-hub.js': [
    ['window.localStorage', 'window.sessionStorage'],
    ["    var p = window.location.pathname || '/';", "    if (window.cheminBoutique) return window.cheminBoutique();\n    var p = window.location.pathname || '/';"],
  ],
};

function retoucher(fichier) {
  let code = lire(fichier).replace(/\r\n/g, '\n');
  for (const [avant, apres] of RETOUCHES[fichier] || []) {
    if (!code.includes(avant)) throw new Error(`Retouche à revoir dans ${fichier} : « ${avant.slice(0, 60)} » introuvable.`);
    code = code.replaceAll(avant, apres);
  }
  return code;
}

const analyticsHub = {
  name: 'analytics-hub',
  setup(b) {
    const remplacants = { sqlite: 'sqlite', fs: 'fs', path: 'path', http: 'http', crypto: 'crypto', zlib: 'vide', util: 'vide' };
    b.onResolve({ filter: /^node:/ }, ({ path: p }) => ({ path: path.join(ICI, 'node', remplacants[p.slice(5)] + '.js') }));
    b.onResolve({ filter: /^ah:(migration|version)$/ }, ({ path: p }) => ({ path: p, namespace: 'ah' }));
    b.onResolve({ filter: /^ah:(server|public)/ }, ({ path: p }) => ({ path: path.join(AH, p.slice(3)) }));
    b.onLoad({ filter: /.*/, namespace: 'ah' }, ({ path: p }) =>
      p === 'ah:version'
        ? { contents: `export const version = ${JSON.stringify(JSON.parse(lire('package.json')).version)};` }
        : { contents: `export default ${JSON.stringify(lire('server/migrations/001_init.sql'))};` },
    );
    b.onLoad({ filter: /\.js$/ }, ({ path: p }) => {
      const rel = path.relative(AH, p).replaceAll('\\', '/');
      return RETOUCHES[rel] ? { contents: retoucher(rel) } : null;
    });
  },
};

const commun = { bundle: true, minify: true, charset: 'utf8', legalComments: 'none', logLevel: 'warning', target: 'es2022', plugins: [analyticsHub], nodePaths: [path.join(ICI, 'node_modules'), ...(process.env.NODE_PATH ? [process.env.NODE_PATH] : [])] };

if (fs.readdirSync(path.join(AH, 'server/migrations')).length !== 1) throw new Error('Nouvelle migration : compléter node/fs.js.');
fs.rmSync(APP, { recursive: true, force: true });
fs.mkdirSync(path.join(APP, 'icons'), { recursive: true });

await build({ ...commun, entryPoints: [path.join(ICI, 'worker.js')], outfile: path.join(APP, 'worker.js'), format: 'esm', inject: [path.join(ICI, 'node/globals.js')], define: { 'import.meta.dirname': '"/serveur"' } });
await build({ ...commun, stdin: { contents: "import './pont.js'; import 'ah:public/js/app.js';", resolveDir: ICI }, outfile: path.join(APP, 'app.js'), format: 'iife' });

const sqlite = path.dirname(Object.values(await trouver())[0]);
fs.copyFileSync(path.join(sqlite, 'sqlite3.wasm'), path.join(APP, 'sqlite3.wasm'));
fs.writeFileSync(path.join(APP, 'app.css'), retoucher('public/css/app.css'));
fs.writeFileSync(path.join(APP, 'sdk.js'), retoucher('sdk/analytics-hub.js'));
fs.copyFileSync(path.join(AH, 'public/icons/icon.svg'), path.join(APP, 'icons/icon.svg'));
fs.cpSync(path.join(AH, 'docs'), path.join(APP, 'docs'), { recursive: true });

// Version ajoutée aux adresses : le navigateur ne mélange pas deux constructions.
const v = createHash('sha256');
for (const f of ['app.js', 'app.css', 'worker.js', 'sqlite3.wasm']) v.update(fs.readFileSync(path.join(APP, f)));
const version = v.digest('hex').slice(0, 8);
fs.writeFileSync(
  path.join(APP, 'index.html'),
  `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>Analytics Hub (démo)</title>
    <meta name="robots" content="noindex" />
    <link rel="icon" href="./icons/icon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="./app.css?v=${version}" />
    <script>
${lire('public/js/theme-boot.js')}
    </script>
    <script defer src="./app.js?v=${version}"></script>
  </head>
  <body>
    <div id="app" aria-live="polite">
      <div class="boot">
        <div class="boot-logo" aria-hidden="true"></div>
        <p>Création de 60 jours de visites fictives…</p>
      </div>
    </div>
    <div id="toasts" class="toasts" role="status" aria-live="polite"></div>
    <noscript>Analytics Hub nécessite JavaScript.</noscript>
  </body>
</html>
`,
);
for (const f of fs.readdirSync(APP)) if (fs.statSync(path.join(APP, f)).isFile()) console.log(f.padEnd(14), Math.round(fs.statSync(path.join(APP, f)).size / 1024) + ' Ko');

async function trouver() {
  const r = await build({ stdin: { contents: "import '@sqlite.org/sqlite-wasm'", resolveDir: ICI }, bundle: true, write: false, metafile: true, nodePaths: commun.nodePaths, format: 'esm', logLevel: 'silent' });
  return Object.keys(r.metafile.inputs).filter((f) => f.includes('sqlite-wasm/dist/index')).map((f) => path.resolve(f));
}
