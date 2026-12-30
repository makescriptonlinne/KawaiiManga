/* KawaiiManga · categoría Anime independiente de las fuentes de manga */
(function (global) {
  'use strict';
  const API = global.AnimeAPI;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = encodeURIComponent;
  const decode = (s) => { try { return decodeURIComponent(String(s || '')); } catch (e) { return String(s || ''); } };
  const detailCache = new Map();
  let appSettings = {};

  function providerId(params) {
    const requested = params && params.provider;
    const saved = localStorage.getItem('km_anime_provider');
    let id = API.provider(requested || saved || 'tioanime').id;
    if (API.provider(id).adult && appSettings.adult !== true) id = 'tioanime';
    if (requested && API.providers.some((p) => p.id === requested)) localStorage.setItem('km_anime_provider', id);
    return id;
  }

  function sourceBar(active) {
    const regular = API.providers.filter((p) => !p.adult);
    const link = (p) => '<a class="chip anime-source' + (p.id === active ? ' active' : '') + '" href="#/anime?provider=' + enc(p.id) + '" style="--anime-source-color:' + p.color + '">' + esc(p.name) + '</a>';
    let html = '<section class="anime-provider-group"><b>Anime general</b><div class="chips anime-sources" aria-label="Proveedores de anime general">' + regular.map(link).join('') + '</div></section>';
    if (appSettings.adult === true) {
      html += '<section class="anime-provider-group anime-provider-adult"><b>Video +18</b><div class="chips anime-sources" aria-label="Proveedores adultos de video">' + API.providers.filter((p) => p.adult && p.adultGroup === 'video').map(link).join('') + '</div></section>' +
        '<section class="anime-provider-group anime-provider-adult"><b>Anime +18</b><div class="chips anime-sources" aria-label="Proveedores de anime adulto">' + API.providers.filter((p) => p.adult && p.adultGroup === 'anime').map(link).join('') + '</div></section>';
    } else {
      html += '<p class="anime-adult-locked">Proveedores +18 ocultos. Se muestran solo al habilitar Proveedores adicionales desde las opciones avanzadas.</p>';
    }
    if (active === 'rule34') html += '<form class="rule34-credentials" id="rule34Credentials"><label>Acceso API de Rule34 · solo en memoria</label><input name="userId" inputmode="numeric" autocomplete="off" placeholder="user_id" aria-label="Rule34 user_id" required><input name="apiKey" type="password" autocomplete="new-password" placeholder="api_key personal" aria-label="Rule34 api_key" required><button class="chip active" type="submit">Conectar</button><button class="chip" type="button" id="rule34Clear">Borrar</button><small id="rule34Status">No se guarda en archivos ni ajustes; vuelve a ingresarla al reiniciar la app.</small></form>';
    return html;
  }

  function warning(id) {
    const p = API.provider(id);
    return p.warning ? '<div class="anime-warning"><b>Nota de ' + esc(p.name) + ':</b> ' + esc(p.warning) + '</div>' : '';
  }

  function searchForm(id, q) {
    return '<form class="searchbar anime-search" id="animeSearchForm">' +
      '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg>' +
      '<input id="animeQuery" type="search" maxlength="120" placeholder="Buscar anime…" value="' + esc(q || '') + '" autocomplete="off" spellcheck="false">' +
      '<button class="clear" type="button" id="animeClear" aria-label="Borrar búsqueda"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></form>';
  }

  function normalizeUrl(value, id) {
    if (!value) return '';
    try {
      const base = API.provider(id).base + '/';
      const url = new URL(String(value).trim(), base);
      return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : '';
    } catch (e) { return ''; }
  }

  function image(value, id, title, eager) {
    const url = normalizeUrl(value, id);
    if (!url) return '<span class="ph">' + esc((title || '?').charAt(0).toUpperCase()) + '</span>';
    return '<span class="ph">' + esc((title || '?').charAt(0).toUpperCase()) + '</span><img src="' + esc(url) + '" alt="' + esc(title || '') + '" loading="' + (eager ? 'eager' : 'lazy') + '" decoding="async" referrerpolicy="origin" onload="this.classList.add(\'loaded\')" onerror="this.remove()">';
  }

  function itemCard(item, id, index) {
    if (!item || !item.id) return '';
    const title = item.title || 'Sin título';
    const cover = item.imageUrl || item.poster || item.image || '';
    const count = item.episode ? 'Episodio ' + item.episode : API.provider(id).name;
    return '<a class="mcard anime-card" href="#/anime/detail/' + enc(id) + '/' + enc(item.id) + '" style="animation-delay:' + Math.min(index * 25, 250) + 'ms">' +
      '<div class="cover">' + image(cover, id, title, index < 6) + '</div><h4>' + esc(title) + '</h4>' +
      '<div class="meta"><i class="src" style="background:' + API.provider(id).color + '"></i>' + esc(count) + '</div></a>';
  }

  function grid(items, id) {
    const rows = (Array.isArray(items) ? items : []).filter((x) => x && x.id).slice(0, appSettings.animeLite ? 24 : 48);
    if (!rows.length) return '<div class="empty"><div class="ic">◌</div><h3>Sin resultados</h3><p>El proveedor no devolvió títulos en su respuesta actual. Puedes abrir su sitio oficial para navegar manualmente.</p><button class="chip active" type="button" data-open-anime-source="' + esc(id) + '">Abrir sitio oficial en WebView</button></div>';
    return '<div class="grid anime-grid">' + rows.map((x, i) => itemCard(x, id, i)).join('') + '</div>';
  }

  function pagedGrid(box, id, result, fetchNext) {
    if (!result || !Array.isArray(result.items)) { box.innerHTML = grid(result, id); return; }
    let items = result.items.slice(); let hasMore = !!result.hasMore; let page = 0; let busy = false; let pageError = null;
    const draw = () => {
      box.innerHTML = grid(items, id) + (pageError ? errorBox(pageError, false) : '') + (hasMore ? '<div class="anime-actions"><button class="chip active" type="button" id="animeLoadMore"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Cargando…' : pageError ? 'Reintentar carga' : 'Cargar más publicaciones') + '</button></div>' : '');
      const button = box.querySelector('#animeLoadMore');
      if (button) button.onclick = async () => {
        if (busy) return; busy = true; pageError = null; draw();
        try { const next = await fetchNext(page + 1); page++; items.push(...(next.items || [])); hasMore = !!next.hasMore; }
        catch (error) { pageError = error; }
        busy = false; draw();
      };
    };
    draw();
  }

  function loading(message) {
    return '<div class="anime-loading"><span class="spin"></span><span>' + esc(message || 'Cargando…') + '</span></div>';
  }

  function errorBox(error, retry) {
    return '<div class="err-card"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>' +
      '<span>' + esc(error && error.message ? error.message : 'La fuente no respondió.') + '</span>' + (retry ? '<button class="anime-retry" type="button">Reintentar</button>' : '') + '</div>';
  }

  function frame(id, title, content, params) {
    return '<div class="anime-page"><div class="anime-heading"><div><div class="anime-kicker">KawaiiManga · categoría separada</div><div class="page-title">' + title + '</div></div>' +
      '<a class="anime-back" href="#/home" aria-label="Volver a Manga">Manga</a></div>' + sourceBar(id) + content + warning(id) + '</div>';
  }

  async function render(route, params, view, settings) {
    appSettings = settings || {};
    params = params || {};
    route = Array.isArray(route) ? route : [];
    if (typeof API.setAdultAccessEnabled === 'function') API.setAdultAccessEnabled(appSettings.adult === true);
    if (global.AnimeHTTP && typeof global.AnimeHTTP.setAdultAccessEnabled === 'function') global.AnimeHTTP.setAdultAccessEnabled(appSettings.adult === true);
    const requestedId = params.provider || localStorage.getItem('km_anime_provider') || '';
    const requestedProvider = API.providers.find((p) => p.id === requestedId);
    if (requestedProvider && requestedProvider.adult && appSettings.adult !== true) return renderAdultLocked(view);
    const sub = route[0] || 'home';
    const id = providerId(params);
    if (API.provider(id).manualPage) return renderManualProvider(id, view);
    if (sub === 'detail') return renderDetail(id, decode(route[2]), view);
    if (sub === 'watch') return renderWatch(id, decode(route[2]), decode(route[3]), view);
    if (sub === 'genres') return renderGenres(id, view);
    if (sub === 'search') return renderSearch(id, params, view);
    if (sub === 'catalog') return renderCatalog(id, params, view);
    return renderHome(id, view);
  }

  function renderManualProvider(id, view) {
    const provider = API.provider(id);
    const isHentaila = id === 'hentaila';
    const isErome = id === 'erome';
    const isPornhub = id === 'pornhub';
    const content = isHentaila
      ? '<p class="page-sub">Navegación directa al catálogo +18 de Hentaila.io. Busca desde aquí o abre géneros; los episodios permanecen en la página oficial.</p>' +
        '<form class="searchbar anime-search" id="hentailaSearch"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg><input id="hentailaQuery" type="search" maxlength="120" placeholder="Buscar en Hentaila…" autocomplete="off"><button class="chip active anime-submit" type="submit" aria-label="Buscar">Buscar</button></form>' +
        '<div class="anime-actions"><button class="chip active" id="openManualProvider" type="button">Abrir catálogo</button><button class="chip" id="openHentailaGenres" type="button">Géneros</button></div>'
      : (isErome || isPornhub)
        ? '<p class="page-sub">Busca desde aquí. El catálogo, las miniaturas y el reproductor permanecen en la página oficial del proveedor, abierta dentro de la app.</p>' +
          '<form class="searchbar anime-search" id="' + id + 'Search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg><input id="' + id + 'Query" type="search" maxlength="120" placeholder="Buscar en ' + esc(provider.name) + '…" autocomplete="off"><button class="chip active anime-submit" type="submit" aria-label="Buscar">Buscar</button></form>' +
          '<div class="anime-actions"><button class="chip active" id="openManualProvider" type="button">Abrir catálogo oficial</button></div>' +
          '<p class="anime-official-note">Se usa el sitio y reproductor oficiales. El contenido no se copia al lector de manga ni se envía a ExoPlayer.</p>'
      : '<p class="page-sub">Fuente de video +18 en modo manual. Explora, busca y reproduce dentro del sitio oficial, sin importar ni combinar sus resultados con el catálogo Anime.</p>' +
        '<div class="anime-actions"><button class="chip active" id="openManualProvider" type="button">Abrir sitio oficial en WebView</button></div>';
    view.innerHTML = frame(id, 'Explorar ' + esc(provider.name), content + '<p class="anime-player-hint">Acceso restringido al control +18. La app no descarga medios, no extrae streams ni intenta eludir CAPTCHA o protecciones del sitio.</p>', {});
    const open = (url, title, button) => {
      if (global.AnimeHTTP && typeof global.AnimeHTTP.openBrowserPage === 'function') global.AnimeHTTP.openBrowserPage(url, title, id);
      else if (button) button.textContent = 'WebView no disponible';
    };
    const button = view.querySelector('#openManualProvider');
    if (button) button.onclick = () => open(provider.base + '/', 'Explorar ' + provider.name, button);
    const genres = view.querySelector('#openHentailaGenres');
    if (genres) genres.onclick = () => open(provider.base + '/directorio-hentai/', 'Géneros · Hentaila.io', genres);
    const searchConfig = isHentaila
      ? { form: '#hentailaSearch', input: '#hentailaQuery', title: 'Buscar en Hentaila.io', url: (q) => provider.base + '/search/?q=' + enc(q) + '&match=all&sort=recent&page=1' }
      : isErome
        ? { form: '#eromeSearch', input: '#eromeQuery', title: 'Buscar en Erome', url: (q) => 'https://www.erome.com/search?q=' + enc(q) }
        : isPornhub
          ? { form: '#pornhubSearch', input: '#pornhubQuery', title: 'Buscar en Pornhub', url: (q) => provider.base + '/video/search?search=' + enc(q) }
          : null;
    const form = searchConfig && view.querySelector(searchConfig.form);
    if (form) form.onsubmit = (event) => {
      event.preventDefault();
      const input = view.querySelector(searchConfig.input);
      const query = input.value.trim();
      if (query.length < 2) { input.focus(); return; }
      open(searchConfig.url(query), searchConfig.title, form.querySelector('button'));
    };
  }

  function renderAdultLocked(view) {
    view.innerHTML = frame('tioanime', 'Fuentes +18 ocultas', '<div class="anime-adult-lock"><b>Acceso desactivado</b><p>Los proveedores adultos de Anime permanecen ocultos y no se consultan mientras Proveedores adicionales esté desactivado.</p><a class="chip" href="#/settings">Ir a Ajustes</a></div>', {});
  }

  async function renderHome(id, view) {
    view.innerHTML = frame(id, 'Anime', '<p class="page-sub">Fuentes de anime general separadas de manga; los proveedores +18 aparecen en secciones independientes solo cuando se habilitan. Los sitios manuales se abren en WebView.</p>' +
      searchForm(id, '') + '<div class="anime-actions"><a class="chip active" href="#/anime/catalog?provider=' + enc(id) + '">Ver catálogo</a>' +
      '<a class="chip" href="#/anime/genres?provider=' + enc(id) + '">Géneros</a></div>' +
      '<div class="sec-head"><h2><span class="dot"></span>Anime disponibles</h2><a href="#/anime/catalog?provider=' + enc(id) + '">Catálogo</a></div>' +
      '<div id="animeResults">' + loading('Consultando ' + API.provider(id).name + '…') + '</div>', {});
    bindSearch(id, view);
    const box = view.querySelector('#animeResults');
    try {
      const result = await API.latest(id);
      if (box && box.isConnected) pagedGrid(box, id, result, (page) => API.latest(id, page));
    } catch (e) { if (box && box.isConnected) box.innerHTML = errorBox(e, true); }
    bindRetry(box, () => renderHome(id, view));
  }

  async function renderCatalog(id, params, view) {
    const genre = params.genre || '';
    const title = genre ? 'Anime · ' + esc(genre) : 'Catálogo Anime';
    view.innerHTML = frame(id, title, '<p class="page-sub">Resultados proporcionados por ' + esc(API.provider(id).name) + '.</p>' +
      '<div class="anime-actions"><a class="chip" href="#/anime/genres?provider=' + enc(id) + '">Elegir género</a>' +
      '<a class="chip" href="#/anime/search?provider=' + enc(id) + '">Buscar</a></div>' +
      '<div id="animeResults">' + loading('Cargando catálogo…') + '</div>', {});
    const box = view.querySelector('#animeResults');
    const load = async () => {
      if (box) box.innerHTML = loading('Cargando catálogo…');
      try {
        const result = genre ? await API.genre(id, genre) : await API.latest(id);
        if (box && box.isConnected) pagedGrid(box, id, result, (page) => genre ? API.genre(id, genre, page) : API.latest(id, page));
      } catch (e) { if (box && box.isConnected) box.innerHTML = errorBox(e, true); }
    };
    await load();
    bindRetry(box, load);
  }

  async function renderSearch(id, params, view) {
    const query = params.q || '';
    view.innerHTML = frame(id, 'Buscar anime', searchForm(id, query) +
      '<div id="animeResults">' + (query ? loading('Buscando…') : '<div class="empty"><div class="ic">⌕</div><h3>Busca una serie</h3><p>La consulta se envía solo al proveedor seleccionado.</p></div>') + '</div>', {});
    bindSearch(id, view);
    const input = view.querySelector('#animeQuery');
    const box = view.querySelector('#animeResults');
    let generation = 0;
    let timer;
    const run = async (q) => {
      q = String(q || '').trim();
      if (q.length < 2) { if (box) box.innerHTML = '<div class="empty"><div class="ic">⌕</div><h3>Escribe al menos 2 caracteres</h3><p></p></div>'; return; }
      const current = ++generation;
      if (box) box.innerHTML = loading('Buscando «' + q + '»…');
      try {
        const result = await API.search(id, q);
        if (current === generation && box && box.isConnected) pagedGrid(box, id, result, (page) => API.search(id, q, page));
      } catch (e) { if (current === generation && box && box.isConnected) box.innerHTML = errorBox(e, true); }
    };
    if (query) run(query);
    if (input) {
      input.addEventListener('input', () => { clearTimeout(timer); const q = input.value.trim(); timer = setTimeout(() => run(q), 420); });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); run(input.value); } });
    }
    bindRetry(box, () => run(input ? input.value : query));
  }

  async function renderGenres(id, view) {
    view.innerHTML = frame(id, 'Géneros de Anime', '<p class="page-sub">Elige una categoría disponible en ' + esc(API.provider(id).name) + '.</p><div id="animeGenres">' + loading('Cargando géneros…') + '</div>', {});
    const box = view.querySelector('#animeGenres');
    try {
      const genres = await API.genres(id);
      if (!box || !box.isConnected) return;
      const list = Array.isArray(genres) ? genres : [];
      box.innerHTML = list.length ? '<div class="anime-genre-grid">' + list.map((g) => {
        const name = typeof g === 'string' ? g : (g && (g.name || g.title || g.id)) || '';
        return name ? '<a class="anime-genre" href="#/anime/catalog?provider=' + enc(id) + '&genre=' + enc(name) + '"><span>' + esc(name) + '</span><b>›</b></a>' : '';
      }).join('') + '</div>' : '<div class="empty"><h3>Sin géneros listados</h3><p>El proveedor no ofrece una lista de géneros.</p></div>';
    } catch (e) { if (box && box.isConnected) box.innerHTML = errorBox(e, true); }
    bindRetry(box, () => renderGenres(id, view));
  }

  async function renderDetail(id, animeId, view) {
    view.innerHTML = frame(id, 'Ficha', loading('Cargando título…'), {});
    try {
      const info = await API.info(id, animeId);
      if (!view.querySelector('.anime-page')) return;
      if (id === 'rule34') {
        const postLink = normalizeUrl(info.postUrl, id);
        const tags = (info.genres || []).map((tag) => '<span class="tag-pill">' + esc(tag) + '</span>').join('');
        view.querySelector('.anime-page').innerHTML = '<div class="anime-heading"><div><div class="anime-kicker">Rule34 · publicación #' + esc(animeId) + '</div><div class="page-title">' + esc(info.title || 'Publicación') + '</div></div><a class="anime-back" href="#/anime/catalog?provider=rule34">Catálogo</a></div>' +
          sourceBar(id) + '<div class="anime-detail">' + (info.poster ? '<img class="anime-poster" src="' + esc(normalizeUrl(info.poster, id)) + '" alt="Vista previa de la publicación" referrerpolicy="origin" loading="lazy">' : '') +
          '<div class="anime-detail-copy"><h2>' + esc(info.title || 'Publicación') + '</h2><p>Publicación +18 independiente; no es un episodio de una serie. Puntuación: ' + esc(info.score || 0) + ' · rating: ' + esc(info.rating || 'explicit') + '</p>' +
          '<div class="detail-tags">' + tags + '</div><a class="chip active" href="' + esc(postLink) + '" target="_blank" rel="noopener noreferrer">Abrir publicación original en Rule34</a></div></div>' + warning(id);
        return;
      }
      const title = info.title || animeId;
      const poster = normalizeUrl(info.poster || info.banner, id);
      const episodes = Array.isArray(info.episodes) ? info.episodes.slice() : [];
      episodes.sort((a, b) => {
        const na = parseFloat(String(a.episode || '').replace(',', '.'));
        const nb = parseFloat(String(b.episode || '').replace(',', '.'));
        return (isNaN(na) ? 0 : na) - (isNaN(nb) ? 0 : nb);
      });
      detailCache.set(id + '|' + animeId, { title, episodes: episodes.slice() });
      if (detailCache.size > 40) detailCache.delete(detailCache.keys().next().value);
      const genres = (info.genres || []).map((g) => '<span class="tag-pill">' + esc(g) + '</span>').join('');
      const episodeRows = episodes.length ? '<div class="anime-episodes">' + episodes.map((ep) => {
        const epNo = String(ep.episode || '').trim();
        if (!epNo) return '';
        return '<a class="anime-episode" href="#/anime/watch/' + enc(id) + '/' + enc(animeId) + '/' + enc(epNo) + '"><span class="anime-ep-icon">▶</span><span><b>Episodio ' + esc(epNo) + '</b><small>' + esc(ep.date || '') + '</small></span><b class="anime-chevron">›</b></a>';
      }).join('') + '</div>' : '<div class="empty"><h3>No hay episodios</h3><p>El proveedor no devolvió una lista para este título.</p></div>';
      view.querySelector('.anime-page').innerHTML = '<div class="anime-heading"><div><div class="anime-kicker">' + esc(API.provider(id).name) + '</div><div class="page-title">' + esc(title) + '</div></div><a class="anime-back" href="#/anime/catalog?provider=' + enc(id) + '">Catálogo</a></div>' +
        sourceBar(id) + '<div class="anime-detail">' + (poster ? '<img class="anime-poster" src="' + esc(poster) + '" alt="" referrerpolicy="origin" onerror="this.remove()">' : '') +
        '<div class="anime-detail-copy"><h2>' + esc(title) + '</h2><p>' + esc(info.synopsis || 'Sin sinopsis disponible.') + '</p><div class="detail-tags">' + genres + '</div></div></div>' +
        '<div class="sec-head"><h2><span class="dot"></span>Episodios</h2><span class="anime-ep-count">' + episodes.length + '</span></div>' + episodeRows + warning(id);
    } catch (e) {
      const box = view.querySelector('.anime-page');
      if (box) { box.innerHTML = '<div class="anime-heading"><div class="page-title">No se pudo abrir la ficha</div><a class="anime-back" href="#/anime">Volver</a></div>' + errorBox(e, true) + warning(id); bindRetry(box, () => renderDetail(id, animeId, view)); }
    }
  }

  async function renderWatch(id, animeId, episode, view) {
    view.innerHTML = frame(id, 'Episodio ' + esc(episode), '<div class="anime-player-note">Se abrirá el reproductor configurado cuando haya una URL de vídeo compatible. Si la fuente solo ofrece una página o un iframe no verificado, se abrirá en un WebView visible; la app no intenta saltar CAPTCHA ni protectores.</div>' +
      '<div id="animePlayer">' + loading('Buscando servidores…') + '</div>' +
      '<p class="anime-watch-back"><a class="chip" href="#/anime/detail/' + enc(id) + '/' + enc(animeId) + '">Volver a la ficha</a></p>', {});
    const box = view.querySelector('#animePlayer');
    try {
      const options = await API.servers(id, animeId, episode);
      if (!box || !box.isConnected) return;
      const list = Array.isArray(options) ? options.filter((s) => s && s.url) : [];
      if (!list.length) { box.innerHTML = '<div class="empty"><h3>No se encontraron servidores</h3><p>El proveedor no devolvió una página o fuente para este episodio.</p></div>'; return; }
      const isBrowserOnly = (item) => !!(item && (item.browserOnly === true || /webview/i.test(item.server || '')));
      const directOptions = list.some((item) => !isBrowserOnly(item));
      const neighborPromise = directOptions ? getAdjacentStreams(id, animeId, episode).catch(() => ({})) : Promise.resolve({});
      let selected = 0;
      let webOpen = appSettings.animePlayer === 'webview';
      const openPage = (item) => {
        const pageUrl = normalizeUrl(item && item.url, id);
        if (!pageUrl) return;
        const cached = detailCache.get(id + '|' + animeId);
        const animeTitle = cached && cached.title ? cached.title : animeId;
        if (global.AnimeHTTP && typeof global.AnimeHTTP.openBrowserPage === 'function') {
          global.AnimeHTTP.openBrowserPage(pageUrl, animeTitle + ' · Episodio ' + episode, id);
        }
      };
      const draw = () => {
        const current = list[selected];
        const url = normalizeUrl(current.url, id);
        const label = current.server || ('Servidor ' + (selected + 1));
        const browserOnly = isBrowserOnly(current);
        const browserAction = '<div class="anime-server-list anime-server-actions"><button type="button" class="chip active" data-action="browser">Abrir página en WebView</button></div>' +
          '<div class="anime-player-hint">Esta fuente no entregó una URL de vídeo directo verificable. Se abrirá la página del proveedor para que controles la reproducción.</div>';
        const playerActions = '<div class="anime-server-list anime-server-actions"><button type="button" class="chip' + (appSettings.animePlayer !== 'webview' ? ' active' : '') + '" data-action="native">ExoPlayer</button><button type="button" class="chip' + (appSettings.animePlayer === 'webview' ? ' active' : '') + '" data-action="web">WebView</button></div>' +
          (webOpen ? '<div class="anime-frame-wrap"><iframe src="' + esc(url) + '" title="' + esc(label) + ' · episodio ' + esc(episode) + '" referrerpolicy="origin" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>' : '<div class="anime-player-hint">El enlace del servidor se resolverá dentro del reproductor nativo. El modo web solo se carga si lo eliges.</div>');
        box.innerHTML = '<div class="anime-server-list">' + list.map((s, i) => '<button type="button" class="chip' + (i === selected ? ' active' : '') + '" data-server="' + i + '">' + esc(s.server || ('Servidor ' + (i + 1))) + '</button>').join('') + '</div>' +
          (url ? (browserOnly ? browserAction : playerActions) : '<div class="empty"><h3>Enlace no compatible</h3><p>Se rechazó una URL que no usa HTTP o HTTPS.</p></div>') +
          '<p class="anime-player-hint">La disponibilidad depende del host externo y sus enlaces pueden caducar o bloquear la reproducción en apps.</p>';
        box.querySelectorAll('[data-server]').forEach((button) => { button.onclick = () => { selected = Number(button.dataset.server); webOpen = appSettings.animePlayer === 'webview'; draw(); if (isBrowserOnly(list[selected])) openPage(list[selected]); }; });
        const pageButton = box.querySelector('[data-action="browser"]');
        if (pageButton) pageButton.onclick = () => openPage(current);
        const webButton = box.querySelector('[data-action="web"]');
        if (webButton) webButton.onclick = () => { webOpen = true; draw(); };
        const nativeButton = box.querySelector('[data-action="native"]');
        if (nativeButton) nativeButton.onclick = async () => {
          if (!global.AnimeHTTP || typeof global.AnimeHTTP.openPlayer !== 'function') {
            nativeButton.textContent = 'ExoPlayer no disponible';
            return;
          }
          nativeButton.disabled = true;
          nativeButton.textContent = 'Preparando episodio…';
          try {
            const neighbors = await Promise.race([neighborPromise, new Promise((resolve) => setTimeout(() => resolve({}), 500))]);
            const previous = neighbors.previous || {};
            const next = neighbors.next || {};
            const cached = detailCache.get(id + '|' + animeId);
            const animeTitle = cached && cached.title ? cached.title : animeId;
            global.AnimeHTTP.openPlayer(url, animeTitle + ' · Episodio ' + episode,
              API.provider(id).base + '/', id, animeId, String(episode),
              previous.url || '', previous.title || '', next.url || '', next.title || '',
              JSON.stringify(list.filter((item) => !isBrowserOnly(item)).map((item) => normalizeUrl(item && item.url, id)).filter(Boolean)));
            nativeButton.textContent = 'Abriendo ExoPlayer…';
          } catch (e) {
            nativeButton.disabled = false;
            nativeButton.textContent = 'Reintentar ExoPlayer';
          }
        };
      };
      draw();
      if (isBrowserOnly(list[0])) setTimeout(() => { if (box.isConnected) openPage(list[0]); }, 0);
      else if (appSettings.animePlayer !== 'webview') {
        const button = box.querySelector('[data-action="native"]');
        if (button) setTimeout(() => { if (button.isConnected && !button.disabled) button.click(); }, 0);
      }
    } catch (e) { if (box && box.isConnected) box.innerHTML = errorBox(e, true); bindRetry(box, () => renderWatch(id, animeId, episode, view)); }
  }

  async function getAdjacentStreams(id, animeId, currentEpisode) {
    const key = id + '|' + animeId;
    let detail = detailCache.get(key);
    if (!detail) {
      const info = await API.info(id, animeId);
      const episodes = Array.isArray(info.episodes) ? info.episodes.slice() : [];
      episodes.sort((a, b) => Number(a.episode) - Number(b.episode));
      detail = { title: info.title || animeId, episodes };
      detailCache.set(key, detail);
    }
    const episodes = detail.episodes || [];
    const current = String(currentEpisode || '').trim();
    let index = episodes.findIndex((item) => String(item && item.episode || '').trim() === current);
    if (index < 0) index = episodes.findIndex((item) => Number(item && item.episode) === Number(current));
    const getServer = async (item) => {
      const number = String(item && item.episode || '').trim();
      // El puente Anime actual acepta episodios enteros; no inventar rutas para especiales o temporadas.
      if (!/^\d+$/.test(number)) return null;
      const servers = await API.servers(id, animeId, number);
      const selected = (Array.isArray(servers) ? servers : []).find((server) => server && server.url && server.browserOnly !== true && !/webview/i.test(server.server || ''));
      const url = selected ? normalizeUrl(selected.url, id) : '';
      if (!url) return null;
      return { url, title: (detail.title || animeId) + ' · Episodio ' + number };
    };
    if (index < 0) return {};
    const previousItem = index > 0 ? episodes[index - 1] : null;
    const nextItem = index + 1 < episodes.length ? episodes[index + 1] : null;
    const values = await Promise.all([
      previousItem ? getServer(previousItem).catch(() => null) : Promise.resolve(null),
      nextItem ? getServer(nextItem).catch(() => null) : Promise.resolve(null)
    ]);
    return { previous: values[0], next: values[1] };
  }

  function bindSearch(id, view) {
    const form = view.querySelector('#animeSearchForm');
    if (!form) return;
    form.onsubmit = (e) => {
      e.preventDefault();
      const input = form.querySelector('#animeQuery');
      const q = input ? input.value.trim() : '';
      if (q.length < 2) { if (input) input.focus(); return; }
      global.location.hash = '#/anime/search?provider=' + enc(id) + '&q=' + enc(q);
    };
    const clear = form.querySelector('#animeClear');
    if (clear) clear.onclick = () => { const input = form.querySelector('#animeQuery'); input.value = ''; input.focus(); };
  }

  function bindRetry(root, retry) {
    if (!root) return;
    root.addEventListener('click', function handler(e) {
      if (!e.target.closest('.anime-retry')) return;
      root.removeEventListener('click', handler);
      retry();
    });
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-open-anime-source]');
    if (!button) return;
    const id = button.getAttribute('data-open-anime-source');
    const provider = API.provider(id);
    if (global.AnimeHTTP && typeof global.AnimeHTTP.openBrowserPage === 'function') {
      global.AnimeHTTP.openBrowserPage(provider.base, 'Explorar ' + provider.name, provider.id);
    }
  });

  document.addEventListener('submit', (event) => {
    const form = event.target && event.target.id === 'rule34Credentials' ? event.target : null;
    if (!form) return;
    event.preventDefault();
    const status = form.querySelector('#rule34Status');
    try {
      API.configureRule34(form.elements.userId.value, form.elements.apiKey.value);
      form.elements.apiKey.value = '';
      if (status) status.textContent = 'Credenciales en memoria. Ya puedes buscar o cargar publicaciones.';
      global.location.hash = '#/anime/catalog?provider=rule34';
    } catch (error) { if (status) status.textContent = error.message; }
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('#rule34Clear')) return;
    API.clearRule34Credentials();
    const status = document.querySelector('#rule34Status');
    if (status) status.textContent = 'Credenciales borradas de la sesión.';
  });

  global.KawaiiAnimeApp = { render, clearCache() { detailCache.clear(); } };
})(window);
