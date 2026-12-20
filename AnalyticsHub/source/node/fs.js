// Remplace node:fs : quelques fichiers en mémoire (migrations, sauvegardes faites pendant la démo).
import migration from 'ah:migration';
import { version } from 'ah:version';
import { tailleBase } from './sqlite.js';

export const fichiers = new Map();
const dossiers = new Set();
const absent = (p) => Object.assign(new Error(`Fichier absent : ${p}`), { code: 'ENOENT' });

const fs = {
  mkdirSync: (p) => void dossiers.add(p),
  existsSync: (p) => fichiers.has(p) || dossiers.has(p),
  readdirSync: (p) =>
    p.endsWith('/migrations') ? ['001_init.sql'] : [...fichiers.keys()].filter((f) => f.startsWith(p + '/')).map((f) => f.slice(p.length + 1)),
  readFileSync(p) {
    if (p.endsWith('/001_init.sql')) return migration;
    if (p.endsWith('/package.json')) return JSON.stringify({ version });
    throw absent(p);
  },
  statSync(p) {
    if (p === ':memory:') return { size: tailleBase() };
    const f = fichiers.get(p);
    if (!f) throw absent(p);
    return { size: f.octets.length, mtimeMs: f.date };
  },
  unlinkSync: (p) => void fichiers.delete(p),
  createReadStream: (p) => ({ pipe: (res) => res.end(fichiers.get(p).octets) }),
};
export default fs;
