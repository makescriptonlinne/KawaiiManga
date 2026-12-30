const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function loadManager(digest) {
  const calls = [];
  const classes = new Set();
  const classList = {
    add(value) { classes.add(value); },
    remove(value) { classes.delete(value); },
    toggle(value, force) { if (force) classes.add(value); else classes.delete(value); },
    contains(value) { return classes.has(value); }
  };
  const elements = Object.fromEntries(['#app', '#updateBanner', '#updateVersion', '#updateTitle', '#updateNotes', '#updateInstall', '#updateRetry', '#updateStatus'].map((key) => [key, { hidden: true, disabled: false, title: '', textContent: '', classList, dataset: {}, setAttribute(name, value) { this[name] = value; } }]));
  elements['#app'].inert = false;
  let clickHandler = null;
  const listeners = {};
  const document = {
    body: { classList },
    hidden: false,
    querySelector(selector) { return elements[selector] || null; },
    addEventListener(type, listener) { if (type === 'click') clickHandler = listener; listeners['document:' + type] = listener; }
  };
  const release = {
    tag_name: 'v1.0.42', body: '## 1.0.42 — Lectura más ágil\n\n- Lector offline más ágil y búsqueda mejorada.\n- Catálogo con filtros claros.\n\n**Full Changelog**: https://github.com/makescriptonlinne/KawaiiManga/compare/v1.0.41...v1.0.42', draft: false, prerelease: false,
    assets: [{ name: 'KawaiiManga-v1.0.42.apk', browser_download_url: 'https://github.com/makescriptonlinne/KawaiiManga/releases/download/v1.0.42/KawaiiManga-v1.0.42.apk', digest: 'sha256:' + digest }]
  };
  const window = {
    NativeHTTP: {
      platform: () => 'android',
      appVersion: () => '1.0.41',
      installUpdate(url, hash) { calls.push({ url, hash }); }
    },
    API: { net: { async request() { return { body: JSON.stringify(release) }; } } },
    addEventListener(type, listener) { listeners['window:' + type] = listener; }
  };
  const context = { window, API: window.API, document, setTimeout: () => 1, setInterval: () => 2, clearTimeout() {}, Promise, JSON, String, RegExp, Number, Math };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/assets/js/update-manager.js'), 'utf8'), context, { filename: 'update-manager.js' });
  return { window, elements, classes, calls, release, click(targetSelector) { clickHandler({ preventDefault() {}, target: { closest: (selector) => selector === targetSelector ? elements[targetSelector] : null } }); } };
}

test('la actualización obligatoria ocupa toda la app y muestra notas, sin instalar hasta el toque explícito', async () => {
  const digest = 'a'.repeat(64);
  const app = loadManager(digest);
  await app.window.KawaiiUpdates.check();
  assert.equal(app.elements['#updateBanner'].hidden, false);
  assert.equal(app.elements['#updateBanner']['aria-hidden'], 'false');
  assert.equal(app.elements['#app'].inert, true);
  assert.equal(app.classes.has('update-required'), true);
  assert.match(app.elements['#updateVersion'].textContent, /1\.0\.42/);
  assert.match(app.elements['#updateNotes'].textContent, /Lector offline/);
  assert.match(app.elements['#updateNotes'].textContent, /Catálogo con filtros claros/);
  assert.doesNotMatch(app.elements['#updateNotes'].textContent, /Full Changelog|github\.com|\*\*/);
  assert.match(app.elements['#updateInstall'].textContent, /Actualizar para continuar/);
  assert.equal(app.calls.length, 0, 'Consultar la release nunca inicia descarga ni instalación');

  app.click('#updateInstall');
  assert.equal(app.calls.length, 1, 'La descarga verificada se solicita solo tras el toque explícito');
  assert.equal(app.calls[0].hash, digest);
  assert.match(app.elements['#updateStatus'].textContent, /No se instalará sin tu permiso/);
});

test('una suma ausente o inválida mantiene el bloqueo pero no permite descargar una APK sin verificar', async () => {
  const app = loadManager('not-a-digest');
  await app.window.KawaiiUpdates.check();
  assert.equal(app.elements['#updateBanner'].hidden, false);
  assert.equal(app.elements['#app'].inert, true);
  assert.equal(app.elements['#updateInstall'].disabled, true);
  assert.equal(app.elements['#updateRetry'].hidden, false);
  app.click('#updateInstall');
  assert.equal(app.calls.length, 0);
});

test('fallo de red antes de verificar una versión nueva no bloquea una app sin actualización conocida', async () => {
  const app = loadManager('a'.repeat(64));
  app.window.API.net.request = async () => { throw new Error('offline'); };
  await app.window.KawaiiUpdates.check();
  assert.equal(app.elements['#updateBanner'].hidden, true);
  assert.equal(app.elements['#app'].inert, false);
  assert.equal(app.classes.has('update-required'), false);
  assert.equal(app.calls.length, 0);
});
