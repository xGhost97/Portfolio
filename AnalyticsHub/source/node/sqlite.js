// Remplace node:sqlite par SQLite compilé en WebAssembly (même interface que DatabaseSync).
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { fichiers } from './fs.js';

let sqlite3 = null;
const ouvertes = new Set();

export async function chargerSqlite(urlWasm) {
  sqlite3 = await sqlite3InitModule({ locateFile: () => urlWasm, print: () => {}, printErr: () => {} });
}

export function tailleBase() {
  const [db] = ouvertes;
  return db ? db.selectValue('PRAGMA page_count') * db.selectValue('PRAGMA page_size') : 0;
}

// Textes : un seul tampon réutilisé, et les fonctions WebAssembly appelées directement.
// L'enveloppe fournie avec SQLite fait la même chose, mais deux fois plus lentement au chargement de la démo.
const encodeur = new TextEncoder();
const decodeur = new TextDecoder();
const COPIE = -1; // SQLITE_TRANSIENT : SQLite garde sa propre copie
let tampon = { adresse: 0, taille: 0 };

function ecrire(texte) {
  const max = texte.length * 3 + 1;
  if (max > tampon.taille) {
    if (tampon.adresse) sqlite3.wasm.dealloc(tampon.adresse);
    const taille = Math.max(max, 65536);
    tampon = { adresse: sqlite3.wasm.alloc(taille), taille };
  }
  return encodeur.encodeInto(texte, sqlite3.wasm.heap8u().subarray(tampon.adresse, tampon.adresse + max)).written;
}

class Requete {
  constructor(db, sql) {
    this.db = db;
    this.c = sqlite3.wasm.exports;
    const st = db.prepare(sql);
    this.st = st.pointer;
    this.objet = st; // évite que la requête soit libérée
    this.colonnes = st.columnCount ? st.getColumnNames([]) : [];
    this.parametres = st.parameterCount;
  }
  lier(params) {
    const { c, st } = this;
    for (let i = 1; i <= this.parametres; i++) {
      const v = params[i - 1];
      let code;
      if (v === undefined || v === null) code = c.sqlite3_bind_null(st, i);
      else if (typeof v === 'bigint') code = c.sqlite3_bind_int64(st, i, v);
      else if (typeof v === 'number') code = c.sqlite3_bind_double(st, i, v);
      else if (typeof v === 'string') {
        const n = ecrire(v); // avant de lire l'adresse : le tampon peut être remplacé
        code = c.sqlite3_bind_text(st, i, tampon.adresse, n, COPIE);
      } else throw new TypeError(`Paramètre ${i} : type ${typeof v} non pris en charge`);
      if (code) this.erreur();
    }
  }
  erreur() {
    const message = sqlite3.capi.sqlite3_errmsg(this.db.pointer);
    this.c.sqlite3_reset(this.st);
    throw new Error(message);
  }
  avancer() {
    const code = this.c.sqlite3_step(this.st);
    if (code === 100) return true; // SQLITE_ROW
    if (code !== 101) this.erreur(); // SQLITE_DONE
    return false;
  }
  valeur(i) {
    const { c, st } = this;
    switch (c.sqlite3_column_type(st, i)) {
      case 1:
        return Number(c.sqlite3_column_int64(st, i));
      case 2:
        return c.sqlite3_column_double(st, i);
      case 3: {
        const p = c.sqlite3_column_text(st, i);
        return decodeur.decode(sqlite3.wasm.heap8u().subarray(p, p + c.sqlite3_column_bytes(st, i)));
      }
      case 4: {
        const p = c.sqlite3_column_blob(st, i);
        return sqlite3.wasm.heap8u().slice(p, p + c.sqlite3_column_bytes(st, i));
      }
      default:
        return null;
    }
  }
  ligne() {
    const o = {};
    for (let i = 0; i < this.colonnes.length; i++) o[this.colonnes[i]] = this.valeur(i);
    return o;
  }
  *iterate(...params) {
    this.c.sqlite3_reset(this.st);
    this.lier(params);
    try {
      while (this.avancer()) yield this.ligne();
    } finally {
      this.c.sqlite3_reset(this.st);
    }
  }
  get(...params) {
    for (const ligne of this.iterate(...params)) return ligne;
    return undefined;
  }
  all(...params) {
    return [...this.iterate(...params)];
  }
  run(...params) {
    this.c.sqlite3_reset(this.st);
    this.lier(params);
    while (this.avancer());
    this.c.sqlite3_reset(this.st);
    return { changes: this.c.sqlite3_changes(this.db.pointer), lastInsertRowid: Number(this.c.sqlite3_last_insert_rowid(this.db.pointer)) };
  }
}

export class DatabaseSync {
  constructor() {
    this.db = new sqlite3.oo1.DB(':memory:', 'c');
    ouvertes.add(this.db);
  }
  exec(sql) {
    const copie = /^\s*VACUUM INTO '(.+)'\s*$/.exec(sql);
    if (copie) fichiers.set(copie[1].replace(/''/g, "'"), { octets: sqlite3.capi.sqlite3_js_db_export(this.db.pointer), date: Date.now() });
    else this.db.exec(sql);
  }
  prepare(sql) {
    return new Requete(this.db, sql);
  }
  close() {
    ouvertes.delete(this.db);
    this.db.close();
  }
}
