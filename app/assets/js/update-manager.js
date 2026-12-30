/* Actualizaciones oficiales de KawaiiManga mediante GitHub Releases. */
(function (global) {
  'use strict';
  const OWNER = 'makescriptonlinne';
  const REPO = 'KawaiiManga';
  const RELEASE_API = 'https://api.github.com/repos/' + OWNER + '/' + REPO + '/releases/latest';
  const DISMISSED_KEY = 'km_update_dismissed_release';
  const $ = (selector) => document.querySelector(selector);
  let currentRelease = null;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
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
  function setStatus(message) {
    const status = $('#updateStatus');
    if (status) status.textContent = message || '';
    const button = $('#updateInstall');
    if (button && !button.dataset.busy) button.textContent = 'Descargar y abrir instalador';
  }
  function render(release, asset, hash) {
    const localVersion = global.NativeHTTP.appVersion();
    const remoteVersion = String(release.tag_name || '').replace(/^v/i, '');
    if (!remoteVersion || !isNewer(remoteVersion, localVersion)) return;
    if (localStorage.getItem(DISMISSED_KEY) === release.tag_name) return;
    currentRelease = { release, asset, hash, remoteVersion };
    const banner = $('#updateBanner');
    if (!banner) return;
    const notes = String(release.body || 'Esta versión incluye mejoras y correcciones.').trim().slice(0, 1800);
    $('#updateVersion').textContent = 'Versión ' + remoteVersion + ' disponible';
    $('#updateNotes').textContent = notes || 'Esta versión incluye mejoras y correcciones.';
    const install = $('#updateInstall');
    install.disabled = !asset || !hash;
    install.title = install.disabled ? 'La release no contiene una APK con suma SHA-256 verificable.' : '';
    install.textContent = install.disabled ? 'Descarga no verificada' : 'Descargar y abrir instalador';
    banner.hidden = false;
    banner.classList.add('update-banner-visible');
  }
  async function check() {
    if (!global.NativeHTTP || global.NativeHTTP.platform() !== 'android' || !global.API || !API.net) return;
    try {
      const response = await API.net.request(RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        ttl: 60 * 60 * 1000
      });
      const release = JSON.parse(response.body);
      if (!release || release.draft || release.prerelease || !Array.isArray(release.assets)) return;
      const asset = release.assets.find((entry) => entry && /\.apk$/i.test(entry.name || '') && typeof entry.browser_download_url === 'string');
      const digest = String(asset && asset.digest || '').replace(/^sha256:/i, '').toLowerCase();
      render(release, asset, /^[a-f0-9]{64}$/.test(digest) ? digest : '');
    } catch (_) { /* Sin red/API disponible: no interrumpir el uso normal. */ }
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('#updateDismiss')) {
      if (currentRelease) localStorage.setItem(DISMISSED_KEY, currentRelease.release.tag_name);
      const banner = $('#updateBanner');
      if (banner) { banner.classList.remove('update-banner-visible'); setTimeout(() => { banner.hidden = true; }, 220); }
    }
    if (event.target.closest('#updateInstall')) {
      if (!currentRelease || !currentRelease.asset || !currentRelease.hash) return;
      const button = $('#updateInstall');
      button.dataset.busy = '1'; button.disabled = true; button.textContent = 'Descargando y verificando…';
      setStatus('Se comprobará SHA-256 y se abrirá el instalador Android. No se instalará sin tu confirmación.');
      global.NativeHTTP.installUpdate(currentRelease.asset.browser_download_url, currentRelease.hash);
    }
  });
  global.__kmUpdateStatus = (message) => {
    setStatus(message);
    const button = $('#updateInstall');
    if (button) { delete button.dataset.busy; button.disabled = !(currentRelease && currentRelease.asset && currentRelease.hash); button.textContent = 'Descargar y abrir instalador'; }
  };
  setTimeout(check, 2400);
  global.KawaiiUpdates = { check };
})(window);
