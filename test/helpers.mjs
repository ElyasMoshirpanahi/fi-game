// Shared test helpers. New tests import these; older files keep their local copies for now.
export const reducer = (engine, content) => (s, ...actions) => actions.reduce((st, a) => engine.reduce(st, a, content), s);
export const fakeStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _map: m };
};
// Books the owner approved beyond the 28 of the source roadmap (content/financial_independence_roadmap_clean.html).
// Adding a later book means adding its id here, never editing a count. Issue #60: b29. Issue #61: b30, b31. Issue #62: b32.
export const SOURCE_BOOKS = 28;
export const ADDED_BOOKS = ['b29', 'b30', 'b31', 'b32'];
