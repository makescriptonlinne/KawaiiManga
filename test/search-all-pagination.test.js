const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function loadApi() {
  const storage = new Map();
  const localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); }
  };
  const context = { localStorage, URL, URLSearchParams, AbortController, fetch, setTimeout, clearTimeout, Promise, Map, Set, Date, Math, String, Number, Array, Object, JSON, RegExp, Error, console };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/assets/js/api.js'), 'utf8'), context, { filename: 'api.js' });
  return context.API;
}

test('searchAll reintenta la página fallida por proveedor sin saltar sus resultados', async () => {
  const api = loadApi();
  const calls = { stable: [], flaky: [], short: [] };
  let flakyFailsOnce = true;
  api.SOURCES.splice(0, api.SOURCES.length,
    { id: 'stable', search: async (_q, page) => { calls.stable.push(page); return { items: [{ src: 'stable', id: String(page) }], hasMore: true }; } },
    { id: 'flaky', search: async (_q, page) => { calls.flaky.push(page); if (flakyFailsOnce) { flakyFailsOnce = false; throw new Error('timeout'); } return { items: [{ src: 'flaky', id: String(page) }], hasMore: true }; } },
    { id: 'short', search: async (_q, page) => { calls.short.push(page); return { items: [{ src: 'short', id: String(page) }], hasMore: page === 0 }; } }
  );

  const first = await api.searchAll(' prueba ', false, 0);
  assert.deepEqual(Array.from(first.sources, (source) => [source.id, source.ok, source.hasMore]), [
    ['stable', true, true], ['flaky', false, true], ['short', true, true]
  ]);
  const second = await api.searchAll('prueba', false, 1);
  assert.deepEqual(calls.stable, [0, 1]);
  assert.deepEqual(calls.flaky, [0, 0], 'La fuente con error vuelve a pedir su página cero');
  assert.deepEqual(calls.short, [0, 1]);
  assert.ok(second.items.some((item) => item.src === 'flaky' && item.id === '0'));
  assert.equal(second.sources.find((source) => source.id === 'short').hasMore, false);

  await api.searchAll('prueba', false, 2);
  assert.deepEqual(calls.short, [0, 1], 'Una fuente agotada no debe repetirse en páginas posteriores');
});
