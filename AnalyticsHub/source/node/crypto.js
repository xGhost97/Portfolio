// Remplace node:crypto. Le SHA-256 est calculé ici car celui du navigateur est asynchrone.
const K = new Uint32Array(64);
const H0 = new Uint32Array(8);
for (let n = 2, i = 0; i < 64; n++) {
  let premier = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) premier = false;
  if (!premier) continue;
  if (i < 8) H0[i] = ((n ** 0.5) % 1) * 2 ** 32;
  K[i++] = ((n ** (1 / 3)) % 1) * 2 ** 32;
}

function sha256(octets) {
  const n = octets.length;
  const m = new Uint8Array(((n + 8) >> 6 << 6) + 64);
  m.set(octets);
  m[n] = 0x80;
  const vue = new DataView(m.buffer);
  vue.setUint32(m.length - 8, Math.floor((n * 8) / 2 ** 32));
  vue.setUint32(m.length - 4, (n * 8) >>> 0);
  const h = H0.slice();
  const w = new Uint32Array(64);
  const rot = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < m.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = vue.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15];
      const b = w[i - 2];
      w[i] = w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, z] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (z + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [z, g, f, e, d, c, b, a] = [g, f, e, (d + t1) | 0, c, b, a, (t1 + t2) | 0];
    }
    [a, b, c, d, e, f, g, z].forEach((v, i) => (h[i] += v));
  }
  const out = Buffer.alloc(32);
  const s = new DataView(out.buffer);
  h.forEach((v, i) => s.setUint32(i * 4, v));
  return out;
}

export default {
  randomUUID: () => globalThis.crypto.randomUUID(),
  randomBytes: (n) => globalThis.crypto.getRandomValues(Buffer.alloc(n)),
  timingSafeEqual: (a, b) => a.length === b.length && a.every((x, i) => x === b[i]),
  createHash: () => {
    const parts = [];
    const api = {
      update: (s) => (parts.push(Buffer.from(s)), api),
      digest: (enc) => {
        const h = sha256(Buffer.concat(parts));
        return enc ? h.toString(enc) : h;
      },
    };
    return api;
  },
  // Démo seulement : rien n'est conservé après la fermeture de la page, un SHA-256 salé remplace scrypt.
  scrypt(mdp, sel, taille, _options, fin) {
    const out = Buffer.alloc(taille);
    for (let i = 0; i * 32 < taille; i++) out.set(sha256(Buffer.concat([Buffer.from([i]), sel, Buffer.from(mdp)])).subarray(0, taille - i * 32), i * 32);
    fin(null, out);
  },
};
