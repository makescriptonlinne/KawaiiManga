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
  function readableNotes(body) {
    const source = String(body || '').replace(/\r/g, '').slice(0, 12000);
    const out = [];
    source.split('\n').forEach((raw) => {
      let line = raw.trim();
      if (!line || /^#{1,6}\s*(what'?s changed|full changelog|new contributors|cambios completos)/i.test(line) || /^#{1,6}\s*v?\d+(?:\.\d+)+(?:\s|$)/i.test(line)) return;
      if (/full changelog|compare\/|github\.com\/[^\s]+\/compare\//i.test(line)) return;
      line = line.replace(/^#{1,6}\s*/, '').replace(/^[-*+]\s+/, '').replace(/^\d+[.)]\s+/, '');
      line = line.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1');
      line = line.replace(/\s+by\s+@?[\w-]+\s+in\s+https?:\/\/\S+/ig, '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
      line = line.replace(/[·|,;:–—-]+\s*$/, '').trim();
      if (!line || line.length < 8 || /^https?:/i.test(line)) return;
      if (!out.includes(line)) out.push(line);
    });
    return out.slice(0, 6);
  }
  function setBlocking(active) {
    const gate = $('#updateBanner');
    const app = $('#app');
    if (!gate) return;
    gate.hidden = !active;
    gate.setAttribute('aria-hidden', active ? 'false' : 'true');
    if (app) app.inert = active;
    if (document.body && document.body.classList) document.body.classList.toggle('update-required', active);
    if (active) {
      const heading = $('#updateVersion');
      if (heading && typeof heading.focus === 'function') heading.focus();
    }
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
    if (title) title.textContent = 'Una versión más cómoda para descubrir historias y volver a tu biblioteca.';
    if (notes) {
      const lines = readableNotes(release.body);
      notes.textContent = lines.length
        ? lines.map((line) => '•  ' + line).join('\n')
        : 'Esta versión trae mejoras y correcciones. Las notas detalladas aún no están disponibles en esta publicación.';
    }
    if (install) {
      install.disabled = !asset || !hash;
      install.title = install.disabled ? 'No se instalará una APK cuya suma SHA-256 no pueda verificarse.' : '';
      install.textContent = install.disabled ? 'APK pendiente de verificación' : 'Actualizar para continuar';
    }
    if (retry) retry.hidden = Boolean(asset && hash);
    setStatus(asset && hash
      ? 'APK oficial · se verificará antes de abrir el instalador de Android.'
      : 'No encontramos una APK con SHA-256 verificable. No se descargará un archivo sin validar; vuelve a comprobar más tarde.');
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
      /* Un fallo de red no puede bloquear la app si no se verificó una versión nueva. */
      if (currentRelease) {
        setStatus('No pudimos verificar la actualización. Comprueba tu conexión y vuelve a intentarlo.');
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
    setStatus('Verificaremos el SHA-256. Después, Android te pedirá confirmar. No se instalará sin tu permiso.');
    global.NativeHTTP.installUpdate(currentRelease.asset.browser_download_url, currentRelease.hash);
  });

  document.addEventListener('keydown', (event) => {
    if (!document.body || !document.body.classList || !document.body.classList.contains('update-required') || event.key !== 'Tab') return;
    const heading = $('#updateVersion');
    const retry = $('#updateRetry');
    const install = $('#updateInstall');
    const controls = [retry && !retry.hidden ? retry : null, install && !install.disabled ? install : null].filter(Boolean);
    const first = controls[0] || heading;
    const last = controls[controls.length - 1] || heading;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === heading)) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  });

  global.__kmUpdateStatus = (message) => {
    setStatus(message);
    const button = $('#updateInstall');
    if (button) {
      delete button.dataset.busy;
      button.disabled = !(currentRelease && currentRelease.asset && currentRelease.hash);
      button.textContent = 'Actualizar para continuar';
    }
    const retry = $('#updateRetry');
    if (retry && /no pudimos|no se pudo|no pudo|permite instalar|error/i.test(String(message || ''))) retry.hidden = false;
  };

  setTimeout(check, 1200);
  setInterval(check, 6 * 60 * 60 * 1000);
  global.addEventListener('online', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  global.KawaiiUpdates = { check, readableNotes };
})(window);
