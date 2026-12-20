// Remplace node:path : chemins simples, séparés par « / ».
const join = (...p) => p.filter(Boolean).join('/').replace(/\/+/g, '/');
export default {
  join,
  sep: '/',
  resolve: (...p) => p.reduce((a, b) => (b.startsWith('/') ? b : join(a, b))),
  dirname: (p) => p.slice(0, p.lastIndexOf('/')) || '/',
  basename: (p) => p.slice(p.lastIndexOf('/') + 1),
  extname: (p) => /\.[^./]+$/.exec(p)?.[0] || '',
};
