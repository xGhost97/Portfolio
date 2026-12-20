// Buffer et process réduits à ce que le serveur utilise.
class Buf extends Uint8Array {
  static alloc = (n) => new Buf(n);
  static from(v, enc) {
    if (typeof v !== 'string') return new Buf(v);
    return new Buf(enc === 'base64' ? Uint8Array.from(atob(v), (c) => c.charCodeAt(0)) : new TextEncoder().encode(v));
  }
  static concat(liste) {
    const out = new Buf(liste.reduce((n, b) => n + b.length, 0));
    let o = 0;
    for (const b of liste) {
      out.set(b, o);
      o += b.length;
    }
    return out;
  }
  toString(enc) {
    if (enc === 'hex') return Array.from(this, (b) => b.toString(16).padStart(2, '0')).join('');
    if (enc === 'base64') return btoa(String.fromCharCode(...this));
    return new TextDecoder().decode(this);
  }
}
export { Buf as Buffer };
export const process = { env: {} };
