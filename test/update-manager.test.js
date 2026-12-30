const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function loadManager(digest) {
  const storage = new Map();
  const localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); }
  };
  const calls = [];
  const classList = { add() {}, remove() {} };
  const elements = Object.fromEntries(['#updateBanner', '#updateVersion', '#updateNotes', '#updateInstall', '#updateStatus'].map((key) => [key, { hidden: true, disabled: false, title: '', textContent: '', classList, dataset: {} }]));
  let clickHandler = null;
  const document = {
    querySelector(selector) { return elements[selector] || null; },
    addEventListener(type, listener) { if (type === 'click') clickHandler = listener; }
  };
  const release = {
    tag_name: 'v1.0.42', body: 'Lector offline más ágil y búsqueda mejorada.', draft: false, prerelease: false,
    assets: [{ name: 'KawaiiManga-v1.0.42.apk', browser_download_url: 'https://github.com/makescriptonlinne/KawaiiManga/releases/download/v1.0.42/KawaiiManga-v1.0.42.apk', digest: 'sha256:' + digest }]
  };
  const window = {
    NativeHTTP: {
      platform: () => 'android',
      appVersion: () => '1.0.41',
      installUpdate(url, hash) { calls.push({ url, hash }); }
    },
    API: { net: { async request() { return { body: JSON.stringify(release) }; } } }
  };
  const context = { window, API: window.API, document, localStorage, setTimeout: () => 1, clearTimeout() {}, Promise, JSON, String, RegExp, Number, Math };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/assets/js/update-manager.js'), 'utf8'), context, { filename: 'update-manager.js' });
  return { window, elements, calls, click(targetSelector) { clickHandler({ target: { closest: (selector) => selector === targetSelector ? elements[targetSelector] : null } }); } };
}

test('muestra aviso y notas de la nueva versión, sin iniciar el instalador hasta el clic', async () => {
  const digest = 'a'.repeat(64);
  const app = loadManager(digest);
  await app.window.KawaiiUpdates.check();
  assert.equal(app.elements['#updateBanner'].hidden, false);
  assert.match(app.elements['#updateVersion'].textContent, /1\.0\.42/);
  assert.match(app.elements['#updateNotes'].textContent, /Lector offline/);
  assert.match(app.elements['#updateInstall'].textContent, /abrir instalador/i);
  assert.equal(app.calls.length, 0, 'Consultar la release nunca inicia descarga ni instalación');

  app.click('#updateInstall');
  assert.equal(app.calls.length, 1, 'La descarga verificada se solicita solo tras el toque explícito');
  assert.equal(app.calls[0].hash, digest);
  assert.match(app.elements['#updateStatus'].textContent, /No se instalará sin tu confirmación/);
});

test('bloquea el botón cuando la release no presenta un digest SHA-256 válido', async () => {
  const app = loadManager('not-a-digest');
  await app.window.KawaiiUpdates.check();
  assert.equal(app.elements['#updateBanner'].hidden, false);
  assert.equal(app.elements['#updateInstall'].disabled, true);
  assert.equal(app.elements['#updateInstall'].textContent, 'Descarga no verificada');
  app.click('#updateInstall');
  assert.equal(app.calls.length, 0);
});
