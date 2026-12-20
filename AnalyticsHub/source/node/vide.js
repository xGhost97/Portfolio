export default {};
export const promisify = (fn) => (...a) => new Promise((ok, ko) => fn(...a, (err, v) => (err ? ko(err) : ok(v))));
