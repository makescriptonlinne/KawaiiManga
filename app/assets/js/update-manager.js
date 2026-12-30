/* Actualizaciones oficiales de KawaiiManga: obligatorias cuando existe una versión más nueva. */
(function (global) {
  'use strict';
  const OWNER = 'makescriptonlinne';
  const REPO = 'KawaiiManga';
  const RELEASE_API = 'https://api.github.com/repos/' + OWNER + '/' + REPO + '/releases/latest';
  const $ = (selector) => document.querySelector(selector);
  let currentRelease = null;
  let checking = false;

  function versionParts(value) {
    const found = String(value || '').match(/\d+/g);
    return found ? found.map(Number) : [0];
  }
  function isNewer(remote, local) {
    const a = versionParts(remote); const b = versionParts(local);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
    }
    return false;
  }
  function setBlocking(active) {
    const gate = $('#updateBanner');
    const app = $('#app');
    if (!gate) return;
    gate.hidden = !active;
    gate.setAttribute('aria-hidden', active ? 'false' : 'true');
    if (app) app.inert = active;
    if (document.body && document.body.classList) document.body.classList.toggle('update-required', active);
  }
  function setStatus(message) {
    const status = $('#updateStatus');
    if (status) status.textContent = message || '';
  }
  function render(release, asset, hash) {
    const localVersion = global.NativeHTTP.appVersion();
    const remoteVersion = String(release.tag_name || '').replace(/^v/i, '');
    if (!remoteVersion || !isNewer(remoteVersion, localVersion)) return false;
    currentRelease = { release, asset, hash, remoteVersion };
    const version = $('#updateVersion');
    const title = $('#updateTitle');
    const notes = $('#updateNotes');
    const install = $('#updateInstall');
    const retry = $('#updateRetry');
    if (version) version.textContent = 'KawaiiManga ' + remoteVersion;
    if (title) title.textContent = 'Actualiza para volver a tu biblioteca y seguir leyendo 💖';
    if (notes) notes.textContent = String(release.body || 'Esta versión incluye mejoras y correcciones.').trim().slice(0, 1800) || 'Esta versión incluye mejoras y correcciones.';
    if (install) {
      install.disabled = !asset || !hash;
      install.title = install.disabled ? 'No se instalará una APK cuya suma SHA-256 no pueda verificarse.' : '';
      install.textContent = install.disabled ? 'APK pendiente de verificación' : '✨ Actualizar para continuar';
    }
    if (retry) retry.hidden = Boolean(asset && hash);
    setStatus(asset && hash
      ? 'La APK oficial se verificará antes de abrir el instalador Android.'
      : 'La release no tiene una APK con SHA-256 verificable. No se descargará un archivo sin validar; vuelve a comprobar en un momento.');
    setBlocking(true);
    return true;
  }
  async function check() {
    if (checking || !global.NativeHTTP || global.NativeHTTP.platform() !== 'android' || !global.API || !global.API.net) return;
    checking = true;
    try {
      const response = await global.API.net.request(RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        ttl: 5 * 60 * 1000
      });
      const release = JSON.parse(response && response.body || '{}');
      if (!release || release.draft || release.prerelease || !Array.isArray(release.assets)) return;
      const asset = release.assets.find((entry) => entry && /\.apk$/i.test(entry.name || '') && typeof entry.browser_download_url === 'string');
      const digest = String(asset && asset.digest || '').replace(/^sha256:/i, '').toLowerCase();
      render(release, asset, /^[a-f0-9]{64}$/.test(digest) ? digest : '');
    } catch (_) {
      /* No se conoce una versión obligatoria hasta verificar GitHub: un fallo de red no bloquea la app. */
      if (currentRelease) {
        setStatus('No se pudo verificar la actualización en este momento. Revisa tu conexión y vuelve a comprobar.');
        const retry = $('#updateRetry');
        if (retry) retry.hidden = false;
      }
    } finally {
      checking = false;
    }
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('#updateRetry')) {
      event.preventDefault();
      check();
      return;
    }
    if (!event.target.closest('#updateInstall')) return;
    event.preventDefault();
    if (!currentRelease || !currentRelease.asset || !currentRelease.hash) return;
    const button = $('#updateInstall');
    if (!button || button.dataset.busy) return;
    button.dataset.busy = '1';
    button.disabled = true;
    button.textContent = 'Descargando y verificando…';
    setStatus('Se comprobará SHA-256. Después, Android te pedirá confirmar la instalación. No se instalará sin tu permiso.');
    global.NativeHTTP.installUpdate(currentRelease.asset.browser_download_url, currentRelease.hash);
  });

  global.__kmUpdateStatus = (message) => {
    setStatus(message);
    const button = $('#updateInstall');
    if (button) {
      delete button.dataset.busy;
      button.disabled = !(currentRelease && currentRelease.asset && currentRelease.hash);
      button.textContent = '✨ Actualizar para continuar';
    }
    const retry = $('#updateRetry');
    if (retry && /no se pudo|no pudo|permite instalar|error/i.test(String(message || ''))) retry.hidden = false;
  };

  setTimeout(check, 1200);
  setInterval(check, 6 * 60 * 60 * 1000);
  global.addEventListener('online', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  global.KawaiiUpdates = { check };
})(window);
