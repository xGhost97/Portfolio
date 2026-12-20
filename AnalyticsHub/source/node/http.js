// Remplace node:http : createServer() ne fait que garder le gestionnaire, appelé ensuite par repondre().
export const serveurs = [];

export default {
  createServer(gestionnaire) {
    const s = {
      gestionnaire,
      listening: false,
      port: 0,
      once() {},
      off() {},
      listen(port, _hote, pret) {
        s.port = port;
        s.listening = true;
        pret();
      },
      address: () => ({ port: s.port }),
      close: (fin) => fin(),
    };
    serveurs.push(s);
    return s;
  },
};

const enOctets = (c) => (typeof c === 'string' ? new TextEncoder().encode(c) : c);

/** Passe une requête à un serveur et attend sa réponse. `surFlux` reçoit les morceaux d'un flux SSE. */
export function repondre(serveur, { method = 'GET', url, headers = {}, body }, surFlux) {
  return new Promise((resolve) => {
    const fermetures = [];
    const req = {
      method,
      url,
      headers,
      socket: { remoteAddress: '127.0.0.1' },
      resume() {},
      on(evt, fn) {
        if (evt === 'data' && body) queueMicrotask(() => fn(Buffer.from(body)));
        if (evt === 'end') queueMicrotask(fn);
        if (evt === 'close') fermetures.push(fn);
      },
    };
    const entetes = {};
    const morceaux = [];
    let status = 200;
    let flux = false;
    const res = {
      headersSent: false,
      on() {},
      setHeader: (k, v) => (entetes[k.toLowerCase()] = v),
      writeHead(code, h = {}) {
        status = code;
        res.headersSent = true;
        for (const [k, v] of Object.entries(h)) entetes[k.toLowerCase()] = v;
        if (surFlux && String(entetes['content-type']).startsWith('text/event-stream')) {
          flux = true;
          resolve({ status, headers: entetes, fermer: () => fermetures.forEach((f) => f()) });
        }
      },
      write(c) {
        if (flux) surFlux(c);
        else morceaux.push(enOctets(c));
        return true;
      },
      end(c) {
        if (c) res.write(c);
        if (!flux) resolve({ status, headers: entetes, body: new Blob(morceaux) });
      },
    };
    serveur.gestionnaire(req, res);
  });
}
