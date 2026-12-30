const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const localStorage = {
  values: new Map(),
  getItem(key) { return this.values.get(key) || null; },
  setItem(key, value) { this.values.set(key, String(value)); },
  removeItem(key) { this.values.delete(key); }
};
const window = { localStorage, btoa: (value) => Buffer.from(value, 'binary').toString('base64'), atob: (value) => Buffer.from(value, 'base64').toString('binary') };
const context = vm.createContext({
  window,
  URL,
  URLSearchParams,
  AbortController,
  TextEncoder,
  setTimeout,
  clearTimeout,
  fetch: async () => { throw new Error('La prueba no permite red'); },
  DOMParser: class { parseFromString() { throw new Error('DOMParser no debe usarse en esta prueba'); } }
});
vm.runInContext(fs.readFileSync('app/assets/js/api.js', 'utf8'), context, { filename: 'api.js' });

(async () => {
  let enabled = false;
  let requests = 0;
  window.API.setAdultAccessGuard(() => enabled);
  const provider = {
    id: 'adult-test', adult: true,
    async search() { requests++; return { items: [], hasMore: false }; },
    async browse() { requests++; return { items: [], hasMore: false }; },
    async detail() { requests++; return { manga: {}, chapters: [] }; },
    async pages() { requests++; return []; },
    async home() { requests++; return { hero: [], rows: [] }; },
    async genres() { requests++; return []; }
  };
  assert.equal(window.API.registerSource(provider), true);
  for (const method of ['search', 'browse', 'detail', 'pages', 'home', 'genres']) {
    assert.throws(() => provider[method]('fixture'), /Acceso \+18 desactivado/);
  }
  assert.equal(requests, 0, 'No debe invocarse ningún método ni provocar peticiones antes del opt-in');
  enabled = true;
  await provider.search('fixture', 0);
  assert.equal(requests, 1, 'El opt-in explícito debe habilitar la llamada');
  console.log('OK: el gate +18 bloquea todas las llamadas cubiertas sin requests antes del opt-in.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
