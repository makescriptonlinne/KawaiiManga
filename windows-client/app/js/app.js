/* =========================================================
   KawaiiManga · aplicación
   ========================================================= */
(function () {
  'use strict';
  const API = window.API;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = encodeURIComponent;

  const DEFAULTS = { source: 'mangadex', mode: 'vertical', saver: false, accent: 'pink', adult: false, mangadexChapterLang: 'es', showManga: true, showAnime: true, animePlayer: 'exo', animeBlockAds: true, animeLite: false };
  const S = {
    settings: Object.assign({}, DEFAULTS, API.store.get('km_settings', {})),
    stack: [],
    detail: new Map(),
    chapters: new Map(),
    home: new Map(),
    reader: null,
    readerResizeHandler: null,
    returnRoute: new Map(),
    searchAll: false,
    searchSnapshot: null,
    restoreSearchScroll: null,
    health: {}
  };
  const saveSettings = () => API.store.set('km_settings', S.settings);

  function applyCategoryTabs() {
    const mangaTabs = ['home', 'catalog', 'genres', 'library'];
    $$('.tab').forEach((tab) => {
      const id = tab.dataset.tab;
      const hidden = (mangaTabs.indexOf(id) >= 0 && S.settings.showManga === false)
        || (id === 'anime' && S.settings.showAnime === false);
      tab.classList.toggle('hidden', hidden);
    });
    const libraryButton = $('#btnLibrary');
    if (libraryButton) libraryButton.classList.toggle('hidden', S.settings.showManga === false);
    document.body.classList.toggle('anime-lite', !!S.settings.animeLite);
  }

  const view = $('#view');
  const tabbar = $('#tabbar');
  const topbar = $('#topbar');
  const splash = $('#splash');

  /* ---------------- utilidades UI ---------------- */
  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function srcColor(id) { return (API.byId(id) || {}).color || '#ff6ba8'; }
  function srcName(id) { return (API.byId(id) || {}).name || id; }

  const GENRE_ES = {
    'action': 'Acción', 'adventure': 'Aventura', 'comedy': 'Comedia', 'drama': 'Drama',
    'fantasy': 'Fantasía', 'romance': 'Romance', 'sci-fi': 'Ciencia ficción', 'sci fi': 'Ciencia ficción',
    'science fiction': 'Ciencia ficción', 'slice of life': 'Recuentos de la vida', 'horror': 'Terror',
    'mystery': 'Misterio', 'psychological': 'Psicológico', 'supernatural': 'Sobrenatural',
    'sports': 'Deportes', 'martial arts': 'Artes marciales', 'school life': 'Escolar', 'shounen': 'Shōnen',
    'shonen': 'Shōnen', 'seinen': 'Seinen', 'josei': 'Josei', 'shoujo': 'Shōjo', 'shojo': 'Shōjo',
    'mecha': 'Mecha', 'music': 'Música', 'historical': 'Histórico', 'isekai': 'Isekai', 'thriller': 'Thriller',
    'ecchi': 'Ecchi', 'gender bender': 'Cambio de género', 'adult': 'Adultos', 'mature': 'Maduro',
    'harem': 'Harem', 'military': 'Militar', 'magic': 'Magia', 'demons': 'Demonios', 'vampire': 'Vampiros',
    'doujinshi': 'Doujinshi', 'one shot': 'One-shot', 'one-shot': 'One-shot', 'tragedy': 'Tragedia',
    'webtoon': 'Webtoon', 'cooking': 'Cocina', 'medical': 'Médico', 'police': 'Policía', 'samurai': 'Samurái',
    'space': 'Espacial', 'time travel': 'Viaje en el tiempo', 'game': 'Juegos', 'cars': 'Coches',
    'kids': 'Infantil', 'parody': 'Parodia', 'super power': 'Superpoderes', 'superpower': 'Superpoderes',
    'smut': 'Smut', 'yaoi': 'Yaoi', 'yuri': 'Yuri', 'hentai': 'Hentai', 'manhwa': 'Manhwa', 'manhua': 'Manhua',
    'manga': 'Manga', 'award winning': 'Premiado', 'gore': 'Gore', 'survival': 'Supervivencia',
    'reincarnation': 'Reencarnación', 'villainess': 'Villana', 'full color': 'A todo color',
    'long strip': 'Tira larga', 'adaptation': 'Adaptación', 'monsters': 'Monstruos', 'ghosts': 'Fantasmas',
    'delinquents': 'Delincuentes', 'office workers': 'Oficina', 'post-apocalyptic': 'Postapocalíptico'
  };
  function genreName(g) {
    const raw = String((g && g.name) || g || '').trim();
    if (!raw) return '';
    const key = raw.toLowerCase();
    if (GENRE_ES[key]) return GENRE_ES[key];
    const norm = key.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    return GENRE_ES[norm] || raw;
  }
  // algunos scans usan su dominio como nombre de grupo ("nose.com"); no aporta nada en el lector
  function scanGroup(g) {
    const v = String(g || '').trim();
    if (!v) return '';
    if (/\.(com|net|org|la|to|me|io|xyz|cc|tv|info|site|online)\b/i.test(v)) return '';
    if (/^(www\.|https?:)/i.test(v)) return '';
    return v;
  }

  // permite redirigir imágenes a un proxy local durante las pruebas
  function imgSrc(u) {
    if (!u) return u;
    return window.__IMG_PROXY ? window.__IMG_PROXY + encodeURIComponent(u) : u;
  }

  function imgTag(url, cls, alt, eager) {
    if (!url) return '';
    return '<img class="' + (cls || '') + '" src="' + esc(imgSrc(url)) + '" alt="' + esc(alt || '') + '" loading="' + (eager ? 'eager' : 'lazy') + '" fetchpriority="' + (eager ? 'high' : 'auto') + '" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add(\'loaded\')" onerror="this.remove()">';
  }

  function cardHTML(m, i) {
    const letter = (m.title || '?').trim().charAt(0).toUpperCase();
    const color = srcColor(m.src);
    return '<a class="mcard" href="#/manga/' + m.src + '/' + enc(m.id) + '" style="animation-delay:' + Math.min(i * 30, 330) + 'ms">' +
      '<div class="cover"><span class="ph">' + esc(letter) + '</span>' +
      imgTag(m.cover, '', m.title, i < 6) +
      (m.chapters ? '<span class="badge">' + esc(m.chapters) + ' cap.</span>' : '') +
      '</div>' +
      '<h4>' + esc(m.title) + '</h4>' +
      '<div class="meta"><i class="src" style="background:' + color + '"></i>' + esc(m.type || srcName(m.src)) + '</div>' +
      '</a>';
  }

  function heroHTML(m, i) {
    return '<a class="hero-card" href="#/manga/' + m.src + '/' + enc(m.id) + '" style="animation-delay:' + (i * 70) + 'ms">' +
      imgTag(m.cover, '', m.title, i < 2) +
      '<span class="shade"></span>' +
      '<div class="hero-info">' +
      '<span class="tag">' + esc(srcName(m.src)) + '</span>' +
      '<h3>' + esc(m.title) + '</h3>' +
      '<p>' + esc(m.desc || (m.genres || []).join(' · ') || 'Descubre esta historia') + '</p>' +
      '</div>' +
      '<span class="hero-cta"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></span>' +
      '</a>';
  }

  function rowHTML(row) {
    if (!row.items || !row.items.length) return '';
    return '<div class="sec-head"><h2><span class="dot"></span>' + esc(row.title) + '</h2>' +
      (row.href ? '<a href="' + row.href + '">Ver todo <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></a>' : '') +
      '</div><div class="row">' + row.items.map(cardHTML).join('') + '</div>';
  }

  function skeletons(n) {
    let h = '<div class="loading-block">';
    for (let i = 0; i < (n || 4); i++) h += '<div class="skel skel-card"></div>';
    return h + '</div>';
  }

  function gridSkeletons(n) {
    let h = '<div class="grid">';
    for (let i = 0; i < (n || 9); i++) h += '<div class="skel" style="height:210px;border-radius:16px"></div>';
    return h + '</div>';
  }

  function errHTML(msg, action) {
    return '<div class="err-card"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>' +
      '<span>' + esc(msg) + '</span>' + (action ? '<button data-retry="1">Reintentar</button>' : '') + '</div>';
  }

  function emptyHTML(title, sub, icon) {
    return '<div class="empty"><div class="ic"><svg viewBox="0 0 24 24">' +
      (icon || '<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h5"/>') +
      '</svg></div><h3>' + esc(title) + '</h3><p>' + esc(sub || '') + '</p></div>';
  }

  function sourcesBar(active, onlyReading) {
    const list = API.SOURCES.filter((s) => !s.adult && (!onlyReading || !s.metaOnly));
    const hasAdditional = S.settings.adult && API.SOURCES.some((s) => s.adult);
    const warning = adultWarningHTML(active);
    return '<div class="sources">' + list.map((s) =>
      '<button class="src-pill' + (s.id === active ? ' active' : '') + '" data-source="' + s.id + '">' +
      '<span class="ico" style="background:' + s.color + '">' + esc(s.name.charAt(0)) + '</span>' +
      esc(s.name) + '<small>' + esc(s.tag) + '</small></button>'
    ).join('') + (hasAdditional ? '<button class="src-pill additional-source' + (API.byId(active).adult ? ' active' : '') + '" data-additional-providers><span class="ico additional-provider-icon">···</span>Proveedores adicionales</button>' : '') + '</div>' + warning;
  }

  function adultWarningHTML(src) {
    const source = API.byId(src);
    if (!S.settings.adult || !source || !source.adult) return '';
    return '<aside class="adult-warning" role="note"><span><b>Contenido +18.</b> Esta fuente puede mostrar material sexual explícito. Solo para adultos según la edad legal de tu región; la app guarda tu elección localmente y no verifica edad.</span><button type="button" data-adult-disable>Ocultar</button></aside>';
  }

  /* ---------------- router ---------------- */
  function parseHash() {
    const h = (location.hash || '#/home').replace(/^#/, '');
    const [path, q] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    const params = {};
    (q || '').split('&').filter(Boolean).forEach((kv) => {
      const [k, v] = kv.split('=');
      params[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
    return { parts, params, raw: h };
  }

  function nav(hash, replace) {
    const target = String(hash || '').replace(/^#/, '');
    if (('#' + target) === location.hash) return;
    const targetParts = target.split('?')[0].split('/').filter(Boolean);
    if (targetParts[0] === 'manga' && targetParts.length >= 3) {
      const current = parseHash();
      if (current.parts[0] === 'search') {
        const id = decodeURIComponent(targetParts.slice(2).join('/'));
        S.returnRoute.set(targetParts[1] + ':' + id, location.hash);
        if (S.searchSnapshot) S.searchSnapshot.scrollY = window.scrollY;
      }
    }
    if (replace) location.replace('#' + target);
    else location.hash = target;
  }

  async function render() {
    const { parts, params } = parseHash();
    const route = parts[0] || 'home';
    const key = route + (parts[1] || '');
    applyCategoryTabs();
    const animeWatchRoute = route === 'anime' && parts[1] === 'watch';
    if (window.AnimeHTTP && window.AnimeHTTP.setWebProtectionEnabled) {
      window.AnimeHTTP.setWebProtectionEnabled(animeWatchRoute && S.settings.animeBlockAds !== false);
    }
    const mangaRoutes = ['home', 'catalog', 'genres', 'search', 'library', 'manga', 'read'];
    if (route === 'anime' && S.settings.showAnime === false) {
      nav(S.settings.showManga === false ? '#/settings' : '#/home', true);
      return;
    }
    if (mangaRoutes.indexOf(route) >= 0 && S.settings.showManga === false) {
      nav(S.settings.showAnime === false ? '#/settings' : '#/anime', true);
      return;
    }
    if (route !== 'read' && S.readerResizeHandler) {
      window.removeEventListener('resize', S.readerResizeHandler);
      S.readerResizeHandler = null;
    }
    if (!S.settings.adult && API.byId(S.settings.source).adult) {
      S.settings.source = 'mangadex';
      saveSettings();
    }
    if (S.stack[S.stack.length - 1] !== location.hash) S.stack.push(location.hash);

    tabbar.classList.remove('hidden');
    topbar.classList.remove('hidden');
    view.className = 'view';
    view.classList.remove('route-in');
    void view.offsetWidth;
    view.classList.add('route-in');
    document.body.classList.remove('reading');
    window.scrollTo(0, 0);

    const guardedSource = route === 'home' || route === 'catalog' || route === 'genres'
      ? (route === 'home' ? S.settings.source : (params.src || S.settings.source))
      : (route === 'manga' || route === 'read' ? parts[1] : '');
    const guardedProvider = API.SOURCES.find((source) => source.id === guardedSource);
    if (guardedProvider && guardedProvider.adult && !S.settings.adult) {
      view.innerHTML = emptyHTML('Fuente +18 desactivada', 'Activa el acceso opcional desde Ajustes. La aceptación es una declaración propia y no verifica tu edad.') +
        '<div style="text-align:center"><a class="chip" href="#/settings">Abrir Ajustes</a></div>';
      window.scrollTo(0, 0);
      return;
    }

    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === route || (route === 'manga' && t.dataset.tab === 'home')));

    try {
      if (route === 'home') await viewHome();
      else if (route === 'catalog') await viewCatalog(params);
      else if (route === 'genres') await viewGenres(params);
      else if (route === 'search') await viewSearch(params);
      else if (route === 'library') await viewLibrary();
      else if (route === 'settings') await viewSettings();
      else if (route === 'anime' && window.KawaiiAnimeApp) await window.KawaiiAnimeApp.render(parts.slice(1), params, view, S.settings);
      else if (route === 'manga') await viewDetail(parts[1], decodeURIComponent(parts.slice(2).join('/')));
      else if (route === 'read') await viewReader(parts[1], decodeURIComponent(parts[2] || ''), decodeURIComponent(parts.slice(3).join('/')));
      else await viewHome();
    } catch (e) {
      view.innerHTML = emptyHTML('Algo salió mal', (e && e.message) || 'Error inesperado') +
        '<div style="text-align:center"><button class="chip" onclick="location.reload()">Reintentar</button></div>';
    }
    if (route === 'search' && S.restoreSearchScroll != null) {
      const restoreY = S.restoreSearchScroll;
      S.restoreSearchScroll = null;
      requestAnimationFrame(() => window.scrollTo(0, restoreY));
    } else window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', () => {
    render();
  });

  /* ---------------- inicio ---------------- */
  async function viewHome() {
    const src = S.settings.source;
    view.innerHTML = '<div class="page-title">Explorar</div>' +
      '<p class="page-sub">Manga · Manhwa · Manhua en un solo lugar</p>' +
      sourcesBar(src) +
      '<div id="homeBody">' + skeletons(4) + '</div>';

    const cached = S.home.get(src);
    if (cached) { paintHome(cached, src); return; }

    try {
      const data = await API.byId(src).home();
      S.home.set(src, data);
      if (parseHash().parts[0] === 'home' && S.settings.source === src) paintHome(data, src);
    } catch (e) {
      const box = $('#homeBody');
      if (box) {
        box.innerHTML = errHTML('No se pudo cargar ' + srcName(src) + '. ' + (e.message || ''), true);
        const retry = box.querySelector('[data-retry]');
        if (retry) retry.onclick = () => { S.home.delete(src); viewHome(); };
      }
    }
  }

  function paintHome(data, src) {
    const box = $('#homeBody');
    if (!box) return;
    const hero = (data.hero || []).slice(0, 6);
    let rows = data.rows || [];
    if ((API.byId(src) || {}).adult) {
      const shown = new Set(hero.map((item) => item.src + ':' + item.id));
      rows = rows.map((row) => Object.assign({}, row, { items: (row.items || []).filter((item) => {
        const key = item.src + ':' + item.id;
        if (shown.has(key)) return false;
        shown.add(key);
        return true;
      }) }));
    }
    let html = '';
    if (hero.length) html += '<div class="hero">' + hero.map(heroHTML).join('') + '</div>';
    html += rows.map(rowHTML).join('');
    if (!html) html = emptyHTML('Sin contenido', 'Esta fuente no devolvió resultados ahora mismo');
    box.innerHTML = html;
    box.style.animation = 'none';
    void box.offsetHeight;
    box.style.animation = 'viewIn .3s ease both';
  }

  /* ---------------- catálogo ---------------- */
  async function viewCatalog(params) {
    const src = params.src || S.settings.source;
    if (params.src) { S.settings.source = src; saveSettings(); }
    const st = {
      type: params.type || 'todos',
      genre: params.genre || '',
      order: params.order || 'popular',
      page: 0,
      items: [],
      hasMore: true,
      busy: false,
      requestId: 0
    };
    const provider = API.byId(src);
    const types = (provider.adult || src === 'manhwaweb' || src === 'mangapill' || src === 'hitomi' || src === 'leermanhwas') ? [] : ['todos', 'manga', 'manhwa', 'manhua'];

    view.innerHTML = '<div class="page-title">Catálogo</div>' +
      '<p class="page-sub">' + esc(provider.name) + ' · ' + esc(provider.tag) + '</p>' +
      sourcesBar(src) +
      '<div class="chips" id="typeChips">' +
      types.map((t) => '<button class="chip' + (t === st.type ? ' active' : '') + '" data-type="' + t + '">' +
        (t === 'todos' ? 'Todos' : t.charAt(0).toUpperCase() + t.slice(1)) + '</button>').join('') +
      '</div>' +
      '<div class="chips" id="orderChips">' +
      [['popular', 'Populares'], ['latest', 'Recientes'], ['rating', 'Mejor valorados']].map(([k, l]) =>
        '<button class="chip' + (k === st.order ? ' active' : '') + '" data-order="' + k + '">' + l + '</button>').join('') +
      '<button class="chip ghost" data-genre-pick="1">Géneros +</button>' +
      '</div>' +
      '<div id="catGrid">' + gridSkeletons(9) + '</div>' +
      '<div id="catMore" style="text-align:center;padding:18px 0 6px"></div>';

    const grid = $('#catGrid');
    const more = $('#catMore');

    async function load(reset) {
      if (st.busy && !reset) return;
      const requestId = ++st.requestId;
      st.busy = true;
      if (reset) { st.page = 0; st.items = []; st.hasMore = true; grid.innerHTML = gridSkeletons(9); more.innerHTML = ''; }
      else {
        const button = $('#loadMore');
        if (button) { button.disabled = true; button.innerHTML = '<span class="spin"></span> Cargando…'; }
      }
      try {
        const res = await provider.browse({ type: st.type, genre: st.genre, order: st.order, page: st.page });
        if (requestId !== st.requestId) return;
        const oldCount = st.items.length;
        const known = new Set(st.items.map((item) => item.src + ':' + item.id));
        (res.items || []).forEach((item) => {
          const id = item.src + ':' + item.id;
          if (!known.has(id)) { known.add(id); st.items.push(item); }
        });
        st.hasMore = !!res.hasMore;
        if (st.items.length === oldCount) st.hasMore = false;
        paint(oldCount > 0);
      } catch (e) {
        if (requestId !== st.requestId) return;
        if (st.items.length) {
          st.page = Math.max(0, st.page - 1);
          more.innerHTML = '<button class="chip" id="loadMore">Reintentar carga</button><p class="search-partial">La página nueva no respondió; tus títulos cargados siguen disponibles.</p>';
          const retry = $('#loadMore');
          if (retry) retry.onclick = loadNextPage;
        } else grid.innerHTML = errHTML('No se pudo cargar el catálogo. ' + (e.message || ''), true);
      } finally { if (requestId === st.requestId) st.busy = false; }
    }

    function loadNextPage() {
      if (st.busy || !st.hasMore) return;
      st.page++;
      load(false);
    }

    function paint(appendOnly) {
      if (!st.items.length) {
        grid.innerHTML = emptyHTML('Sin resultados', 'Prueba con otro género o tipo');
        more.innerHTML = '';
        return;
      }
      if (!grid.querySelector('.grid')) grid.innerHTML = '<div class="grid"></div>';
      const cardGrid = grid.querySelector('.grid');
      if (appendOnly) {
        const rendered = cardGrid.dataset.rendered ? Number(cardGrid.dataset.rendered) : cardGrid.children.length;
        cardGrid.insertAdjacentHTML('beforeend', st.items.slice(rendered).map(cardHTML).join(''));
      } else {
        cardGrid.innerHTML = st.items.map(cardHTML).join('');
      }
      cardGrid.dataset.rendered = String(st.items.length);
      more.innerHTML = st.hasMore ? '<button class="chip" id="loadMore">Cargar más</button>' : '<span style="font-size:11px;color:var(--muted)">Fin de los resultados</span>';
      const b = $('#loadMore');
      if (b) b.onclick = loadNextPage;
    }

    $('#typeChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]');
      if (!b) return;
      st.type = b.dataset.type;
      $$('#typeChips .chip').forEach((c) => c.classList.toggle('active', c === b));
      load(true);
    });
    $('#orderChips').addEventListener('click', (e) => {
      const g = e.target.closest('[data-genre-pick]');
      if (g) { openGenreSheet(src, (genre) => { st.genre = genre; load(true); }); return; }
      const b = e.target.closest('[data-order]');
      if (!b) return;
      st.order = b.dataset.order;
      $$('#orderChips .chip[data-order]').forEach((c) => c.classList.toggle('active', c === b));
      load(true);
    });
    grid.addEventListener('click', (e) => {
      if (e.target.closest('[data-retry]')) load(true);
    });

    await load(true);

    const onScroll = () => {
      if (!st.hasMore || st.busy) return;
      if (window.innerHeight + window.scrollY > document.body.offsetHeight - 700) loadNextPage();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    const obs = new MutationObserver(() => {
      if (!document.getElementById('catGrid')) { window.removeEventListener('scroll', onScroll); obs.disconnect(); }
    });
    obs.observe(view, { childList: true });
  }

  /* ---------------- géneros ---------------- */
  async function viewGenres(params) {
    const src = params.src || S.settings.source;
    const provider = API.byId(src);
    let genres;
    try {
      if (!provider || typeof provider.genres !== 'function') throw new Error('Esta fuente no ofrece un índice de géneros.');
      genres = await provider.genres();
      if (!Array.isArray(genres)) genres = [];
    } catch (error) {
      view.innerHTML = '<div class="page-title">Géneros</div><p class="page-sub">' + esc(provider ? provider.name : src) + '</p>' +
        sourcesBar(src) + errHTML('No se pudieron cargar los géneros: ' + (error && error.message ? error.message : 'error desconocido'), true);
      const retry = $('[data-retry="1"]');
      if (retry) retry.onclick = () => viewGenres(params);
      return;
    }
    if (!genres.length) {
      view.innerHTML = '<div class="page-title">Géneros</div><p class="page-sub">' + esc(provider.name) + '</p>' +
        sourcesBar(src) + emptyHTML('No hay géneros públicos disponibles', 'La fuente no expone ahora un índice de tags utilizable. Prueba la búsqueda del proveedor o vuelve a intentarlo.') +
        '<div class="search-next"><button class="chip" id="genreRetry">Reintentar</button></div>';
      const retry = $('#genreRetry');
      if (retry) retry.onclick = () => viewGenres(params);
      return;
    }
    const palette = ['#ff6ba8', '#a06bff', '#62c8c1', '#ff9f6b', '#6b9bff', '#ff6bd6', '#8ce06b', '#ffd166'];

    view.innerHTML = '<div class="page-title">Géneros</div>' +
      '<p class="page-sub">' + esc(provider.name) + ' · elige uno para explorar</p>' +
      sourcesBar(src) +
      (provider.adult && typeof provider.suggestGenres === 'function' ? '<div class="searchbar genre-filter" id="genreSearchBar"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg><input id="genreSearch" type="search" placeholder="Buscar géneros o etiquetas…" autocomplete="off"></div>' : '') +
      '<div class="genre-grid" id="genreGrid">' + genres.slice(0, 240).map((g, i) =>
        '<a class="genre-tile" href="#/catalog?src=' + src + '&genre=' + enc(g.id) + '">' +
        '<span class="glow" style="background:' + palette[i % palette.length] + '"></span>' +
        '<b>' + esc(genreName(g)) + '</b><span>Explorar' + (g.count ? ' · ' + Number(g.count).toLocaleString('es') : '') + '</span></a>').join('') + '</div>' +
      (genres.length > 240 ? '<div class="search-next"><button class="chip" id="genreMore">Cargar más géneros</button><span id="genreCount">240 / ' + genres.length.toLocaleString('es') + '</span></div>' : '');
    let genreShown = Math.min(240, genres.length);
    const genreMore = $('#genreMore');
    if (genreMore) genreMore.onclick = () => {
      const next = Math.min(genres.length, genreShown + 240);
      const grid = $('#genreGrid');
      grid.insertAdjacentHTML('beforeend', genres.slice(genreShown, next).map((g, offset) => {
        const i = genreShown + offset;
        return '<a class="genre-tile" href="#/catalog?src=' + src + '&genre=' + enc(g.id) + '"><span class="glow" style="background:' + palette[i % palette.length] + '"></span><b>' + esc(genreName(g)) + '</b><span>Explorar · ' + Number(g.count || 0).toLocaleString('es') + '</span></a>';
      }).join(''));
      genreShown = next;
      $('#genreCount').textContent = genreShown.toLocaleString('es') + ' / ' + genres.length.toLocaleString('es');
      if (genreShown >= genres.length) genreMore.remove();
    };
    const genreInput = $('#genreSearch');
    if (genreInput) {
      let genreTimer = 0;
      let genreRequest = 0;
      genreInput.addEventListener('input', () => {
        const raw = genreInput.value.trim();
        const query = raw.toLocaleLowerCase();
        const grid = $('#genreGrid');
        $$('.genre-tile:not([data-live-genre])', grid).forEach((tile) => {
          tile.classList.toggle('hidden', !!query && !tile.textContent.toLocaleLowerCase().includes(query.replace(/_/g, ' ')));
        });
        grid.querySelectorAll('[data-live-genre]').forEach((tile) => tile.remove());
        clearTimeout(genreTimer);
        const request = ++genreRequest;
        if (!raw || typeof provider.suggestGenres !== 'function') return;
        genreTimer = setTimeout(async () => {
          try {
            const results = await provider.suggestGenres(raw);
            if (request !== genreRequest || genreInput.value.trim() !== raw) return;
            const palette = ['#ff6ba8', '#a06bff', '#62c8c1', '#ff9f6b', '#6b9bff', '#ff6bd6', '#8ce06b', '#ffd166'];
            const existing = new Set(Array.from(grid.querySelectorAll('a[href*="&genre="]')).map((tile) => {
              try { return decodeURIComponent(tile.getAttribute('href').split('&genre=')[1] || ''); } catch (_) { return ''; }
            }));
            (results || []).filter((g) => !existing.has(g.id) && g.name.toLocaleLowerCase().includes(raw.replace(/_/g, ' ').split(':').pop().trim().toLocaleLowerCase())).forEach((g, i) => {
              const tile = document.createElement('a');
              tile.className = 'genre-tile';
              tile.dataset.liveGenre = '1';
              tile.href = '#/catalog?src=' + enc(src) + '&genre=' + enc(g.id);
              tile.innerHTML = '<span class="glow" style="background:' + palette[i % palette.length] + '"></span><b>' + esc(g.name) + '</b><span>' + Number(g.count).toLocaleString('es') + ' galerías · explorar</span>';
              grid.appendChild(tile);
            });
          } catch (_) { /* La lista local sigue disponible si tagindex no responde. */ }
        }, 260);
      });
    }
  }

  async function openGenreSheet(src, cb) {
    const genres = await API.byId(src).genres();
    const provider = API.byId(src);
    const rows = genres.map((g) =>
      '<button class="sheet-ch" data-genre="' + esc(g.id) + '"><b>' + esc(genreName(g)) + '</b><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>'
    ).join('');
    openSheet('Filtrar por género', (provider.adult && typeof provider.suggestGenres === 'function'
      ? '<div class="searchbar" style="margin:4px 0 12px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg><input id="hitomiGenreQuery" type="search" placeholder="Buscar tag o escribir una etiqueta…" autocomplete="off"></div><div id="hitomiGenreResults">' + rows + '</div>'
      : rows), (root) => {
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-genre]');
        if (!b) return;
        closeSheet();
        cb(b.dataset.genre);
      });
      const input = $('#hitomiGenreQuery', root);
      if (input && typeof provider.suggestGenres === 'function') {
        let timer = 0, request = 0;
        input.addEventListener('input', () => {
          clearTimeout(timer);
          const raw = input.value.trim(), current = ++request;
          if (!raw) { $('#hitomiGenreResults', root).innerHTML = rows; return; }
          $('#hitomiGenreResults', root).innerHTML = '<div style="padding:12px;text-align:center;color:var(--muted)"><span class="spin"></span> Buscando tags…</div>';
          timer = setTimeout(async () => {
            try {
              const results = await provider.suggestGenres(raw);
              if (current !== request || input.value.trim() !== raw) return;
              $('#hitomiGenreResults', root).innerHTML = (results || []).map((g) =>
                '<button class="sheet-ch" data-genre="' + esc(g.id) + '"><b>' + esc(g.name) + '</b><span>' + Number(g.count).toLocaleString('es') + '</span></button>'
              ).join('') || '<div class="empty" style="padding:18px">No hay tags coincidentes.</div>';
            } catch (error) {
              if (current === request) $('#hitomiGenreResults', root).innerHTML = '<div class="empty" style="padding:18px">No se pudieron cargar sugerencias. Prueba con una etiqueta más corta.</div>';
            }
          }, 240);
        });
      }
    });
  }

  /* ---------------- búsqueda ---------------- */
  async function viewSearch(params) {
    const q0 = params.q || '';
    const recent = API.store.get('km_recent', []);
    view.innerHTML = '<div class="page-title">Buscar</div>' +
      '<div class="searchbar' + (q0 ? ' has' : '') + '" id="sbar">' +
      '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg>' +
      '<input id="q" type="search" placeholder="Título, manhwa, manga..." value="' + esc(q0) + '" autocomplete="off" spellcheck="false">' +
      '<button class="clear" id="qclear"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '</div>' +
      '<div class="chips"><button class="chip' + (S.searchAll ? ' active' : '') + '" id="allBtn">Todas las fuentes</button>' +
      API.SOURCES.filter((s) => !s.metaOnly && !s.adult).map((s) => '<button class="chip" data-src="' + s.id + '">' + esc(s.name) + '</button>').join('') +
      (S.settings.adult ? '<button class="chip additional-source' + (!S.searchAll && API.byId(S.settings.source).adult ? ' active' : '') + '" data-additional-providers>Proveedores adicionales</button>' : '') + '</div>' +
      '<div id="searchAdultWarning">' + ((S.settings.adult && !S.searchAll && API.byId(S.settings.source).adult) ? adultWarningHTML(S.settings.source) : '') + '</div>' +
      '<div id="sBody"></div>';

    const body = $('#sBody');
    const input = $('#q');
    const updateSearchAdultWarning = () => {
      const warning = $('#searchAdultWarning');
      if (!warning) return;
      const active = S.settings.adult && !S.searchAll && API.byId(S.settings.source).adult;
      warning.innerHTML = active ? adultWarningHTML(S.settings.source) : '';
    };

    if (!q0) {
      body.innerHTML = (recent.length ? '<div class="sec-head"><h2><span class="dot"></span>Búsquedas recientes</h2><a href="#" id="clearRecent">Limpiar</a></div><div class="chips" style="flex-wrap:wrap;overflow:visible">' +
        recent.map((r) => '<button class="chip" data-recent="' + esc(r) + '">' + esc(r) + '</button>').join('') + '</div>' : '') +
        '<div class="empty" style="padding-top:26px"><div class="ic"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg></div>' +
        '<h3>¿Qué quieres leer hoy?</h3><p>Busca en tus fuentes habituales.</p></div>';
      const cr = $('#clearRecent');
      if (cr) cr.onclick = (e) => { e.preventDefault(); API.store.del('km_recent'); render(); };
      body.addEventListener('click', (e) => {
        const b = e.target.closest('[data-recent]');
        if (b) { input.value = b.dataset.recent; nav('#/search?q=' + enc(b.dataset.recent)); }
      });
    }

    let t;
    input.addEventListener('input', () => {
      const v = input.value.trim();
      $('#sbar').classList.toggle('has', !!v);
      clearTimeout(t);
      t = setTimeout(() => { if (v.length >= 2) doSearch(v, false); }, 380);
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); doSearch(input.value.trim(), false); } });
    body.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) doSearch(input.value.trim() || q0, false); });
    $('#qclear').onclick = () => {
      clearTimeout(t); searchRequest++; searchItems = []; searchHasMore = false; S.searchSnapshot = null;
      input.value = ''; $('#sbar').classList.remove('has'); body.innerHTML = '';
      history.replaceState(null, '', '#/search'); input.focus();
    };
    $('#allBtn').onclick = (e) => {
      S.searchAll = !S.searchAll;
      e.currentTarget.classList.toggle('active', S.searchAll);
      updateSearchAdultWarning();
      if (input.value.trim()) doSearch(input.value.trim(), false);
    };
    body.parentNode.addEventListener('click', (e) => {
      const b = e.target.closest('[data-src]');
      if (!b) return;
      S.settings.source = b.dataset.src; saveSettings(); S.searchAll = false;
      $$('[data-src]').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      $('#allBtn').classList.remove('active');
      updateSearchAdultWarning();
      if (input.value.trim()) doSearch(input.value.trim(), false);
    });

    let searchRequest = 0;
    let searchPage = 0;
    let searchItems = [];
    let searchHasMore = false;
    function paintSearchResults(failedSources) {
      if (!searchItems.length) { body.innerHTML = emptyHTML('Nada por aquí', 'No encontramos «' + (input.value.trim() || q0) + '». Prueba con otro título o cambia de fuente.'); return; }
      const errors = failedSources.length ? '<p class="search-partial">Algunas fuentes no respondieron: ' + esc(failedSources.join(', ')) + '.</p>' : '';
      body.innerHTML = '<p class="page-sub" style="margin:2px 0 8px">' + searchItems.length + ' resultados' + (S.searchAll ? ' en todas las fuentes' : '') + '</p>' + errors +
        '<div class="grid" id="searchResults">' + searchItems.map(cardHTML).join('') + '</div>' +
        (searchHasMore ? '<div class="search-next"><button class="chip" id="searchMore">Siguiente página</button><span>Mostrando ' + searchItems.length + ' resultados</span></div>' : '<p class="search-end">Fin de los resultados</p>');
      const moreButton = $('#searchMore', body);
      if (moreButton) moreButton.onclick = () => { searchPage++; doSearch(input.value.trim() || q0, true); };
    }
    async function doSearch(q, append) {
      q = String(q || '').trim();
      if (!q) return;
      if (!append && parseHash().parts[0] === 'search' && parseHash().params.q !== q) {
        history.replaceState(null, '', '#/search?q=' + enc(q));
      }
      const requestId = ++searchRequest;
      if (!append) {
        searchPage = 0;
        searchItems = [];
        searchHasMore = false;
        const list = API.store.get('km_recent', []).filter((x) => x !== q);
        list.unshift(q);
        API.store.set('km_recent', list.slice(0, 10));
        body.innerHTML = gridSkeletons(9);
      } else {
        const moreButton = body.querySelector('#searchMore');
        if (moreButton) { moreButton.disabled = true; moreButton.innerHTML = '<span class="spin"></span> Cargando…'; }
      }
      try {
        let items = [], more = false, failedSources = [];
        if (S.searchAll) {
          const result = await API.searchAll(q, false, searchPage);
          items = result.items || [];
          more = !!result.hasMore;
          failedSources = (result.sources || []).filter((source) => !source.ok).map((source) => source.id);
        } else {
          const result = await API.byId(S.settings.source).search(q, searchPage);
          items = result.items || [];
          more = !!result.hasMore;
        }
        if (requestId !== searchRequest) return;
        const known = new Set(searchItems.map((item) => item.src + ':' + item.id));
        items.forEach((item) => { const key = item.src + ':' + item.id; if (!known.has(key)) { known.add(key); searchItems.push(item); } });
        searchHasMore = more && items.length > 0;
        S.searchSnapshot = { q, all: S.searchAll, source: S.settings.source, page: searchPage, items: searchItems.slice(), hasMore: searchHasMore, failedSources, scrollY: S.searchSnapshot && S.searchSnapshot.q === q ? S.searchSnapshot.scrollY : 0 };
        paintSearchResults(failedSources);
      } catch (e) {
        if (requestId !== searchRequest) return;
        if (append && searchItems.length) {
          searchPage = Math.max(0, searchPage - 1);
          const moreButton = $('#searchMore', body);
          if (moreButton) { moreButton.disabled = false; moreButton.textContent = 'Reintentar página'; moreButton.onclick = () => { searchPage++; doSearch(input.value.trim() || q0, true); }; }
          const warning = document.createElement('p'); warning.className = 'search-partial'; warning.textContent = 'No se pudo cargar la página siguiente. Tus resultados actuales siguen disponibles.'; body.appendChild(warning);
        } else body.innerHTML = errHTML('La búsqueda falló. ' + (e.message || ''), true);
      }
    }
    if (q0) {
      const saved = S.searchSnapshot;
      if (saved && saved.q === q0 && saved.all === S.searchAll && saved.source === S.settings.source) {
        searchPage = saved.page; searchItems = saved.items.slice(); searchHasMore = saved.hasMore;
        S.restoreSearchScroll = saved.scrollY || 0;
        paintSearchResults(saved.failedSources || []);
      } else doSearch(q0, false);
    }
  }

  /* ---------------- detalle ---------------- */
  async function viewDetail(src, id) {
    const provider = API.byId(src);
    const cacheKey = src + ':' + id;
    const chapterLang = src === 'mangadex' ? (S.settings.mangadexChapterLang || 'es') : '';
    const detailKey = src === 'mangadex' ? cacheKey + ':lang:' + chapterLang : cacheKey;
    const languageOptions = [['es','Español'],['en','English'],['pt-br','Português (Brasil)'],['fr','Français'],['ja','日本語'],['ko','한국어'],['zh-hans','中文简体'],['zh-hant','中文繁體'],['all','Todos los idiomas']];
    view.innerHTML = '<div class="detail-hero"><div class="detail-bg"></div><div class="detail-top">' +
      '<div class="detail-cover skel"></div><div class="detail-meta"><div class="skel" style="height:22px;margin-bottom:8px"></div>' +
      '<div class="skel" style="height:14px;width:60%;margin-bottom:8px"></div><div class="skel" style="height:14px;width:40%"></div></div></div></div>' +
      '<div style="margin-top:16px">' + skeletons(3) + '</div>';

    let data = S.detail.get(detailKey);
    try {
      if (!data) {
        data = await provider.detail(id, src === 'mangadex' ? { chapterLang } : undefined);
        if (src === 'mangadex' && chapterLang !== (S.settings.mangadexChapterLang || 'es')) return;
        S.detail.set(detailKey, data);
        S.detail.set(cacheKey, data);
      }
      S.chapters.set(cacheKey, data.chapters || []);
    } catch (e) {
      view.innerHTML = errHTML('No se pudo abrir este título. ' + (e.message || ''), true) +
        '<div style="text-align:center;margin-top:10px"><button class="chip" id="backBtn">Volver</button></div>';
      const b = $('#backBtn');
      if (b) b.onclick = () => history.back();
      return;
    }

    const m = data.manga;
    const chapters = data.chapters || [];
    const readMap = API.store.get('km_read', {});
    const prog = API.store.get('km_progress', {})[cacheKey];
    const lib = API.store.get('km_library', []);
    const inLib = lib.some((x) => x.src === src && x.id === id);
    const first = chapters[0];
    const lastRead = prog ? chapters.find((c) => c.id === prog.chapterId) : null;
    const nextRead = lastRead || first;
    const typeLabel = m.type || '';

    const detailReturn = S.returnRoute.get(cacheKey) || '';
    view.innerHTML = adultWarningHTML(src) + (detailReturn ? '<button class="detail-back" id="detailBack"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>Volver a resultados</button>' : '') +
      '<div class="detail-hero">' +
      '<div class="detail-bg">' + imgTag(m.banner || m.cover, '', '', true) + '</div>' +
      '<div class="detail-top">' +
      '<div class="detail-cover"><span class="ph">' + esc((m.title || '?').charAt(0)) + '</span>' + imgTag(m.cover, '', m.title, true) + '</div>' +
      '<div class="detail-meta">' +
      '<h1>' + esc(m.title) + '</h1>' +
      '<p class="detail-alt">' + esc(srcName(src) + ' · ' + (typeLabel || 'Manga') + (m.year ? ' · ' + m.year : '') + (m.status ? ' · ' + m.status : '')) + '</p>' +
      '<div class="detail-tags">' +
      (m.rating ? '<span class="tag-pill hot">★ ' + esc(m.rating) + '</span>' : '') +
      (chapters.length ? '<span class="tag-pill">' + chapters.length + ' capítulos</span>' : '') +
      (m.lang ? '<span class="tag-pill">' + esc(String(m.lang).toUpperCase()) + '</span>' : '') +
      '</div></div></div>' +
      '<div class="actions">' +
      (chapters.length
        ? '<button class="btn btn-primary" id="readBtn"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 016.5 3H20v18H6.5A2.5 2.5 0 014 18.5z"/><path d="M8 7h8M8 11h6"/></svg>' +
          (prog ? 'Continuar cap. ' + esc(prog.num) : 'Empezar a leer') + '</button>'
        : '<button class="btn btn-primary" id="findBtn"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg>Buscar para leer</button>') +
      '<button class="btn btn-ghost' + (inLib ? ' on' : '') + '" id="libBtn" aria-label="Biblioteca"><svg viewBox="0 0 24 24"><path d="M6 4h12a1 1 0 011 1v15l-7-4-7 4V5a1 1 0 011-1z"/></svg></button>' +
      '</div>' +
      (m.desc ? '<p class="synopsis clamped" id="syn">' + esc(m.desc) + '</p><span class="more" id="moreBtn">Leer más</span>' : '') +
      (Array.isArray(m.titleAlternates) && m.titleAlternates.length ? '<div class="title-alternates"><span>Títulos alternativos</span>' + m.titleAlternates.map((title) => '<button class="chip" data-alt-title="' + esc(title) + '">' + esc(title) + '</button>').join('') + '</div>' : '') +
      (src === 'mangaupdates' && m.externalUrl ? '<p class="source-attribution"><a href="' + esc(m.externalUrl) + '" target="_blank" rel="noopener noreferrer">Ver ficha original en MangaUpdates</a></p>' : '') +
      '<div class="detail-tags" style="margin-top:12px">' +
      (m.genres || []).slice(0, 8).map((g) => '<span class="tag-pill">' + esc(g) + '</span>').join('') +
      '</div>' +
      (src === 'mangadex' ? '<div class="md-lang-row"><label for="mdChapterLang">Idioma de los capítulos</label><select id="mdChapterLang">' +
        languageOptions.map(([value, label]) => '<option value="' + value + '"' + (chapterLang === value ? ' selected' : '') + '>' + esc(label) + '</option>').join('') +
        '</select></div>' : '') +
      '<div class="sec-head"><h2><span class="dot"></span>Capítulos</h2>' +
      (chapters.length ? '<a href="#" id="allCh">Ver todos (' + chapters.length + ')</a>' : '') + '</div>' +
      '<div class="ch-list" id="chList">' +
      (chapters.length
        ? chapters.slice(-12).reverse().map((c) => chRowHTML(c, readMap[src + ':' + c.id])).join('')
        : '<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px">' +
          (provider.metaOnly ? (src === 'mangaupdates' ? 'MangaUpdates ofrece metadatos y enlaces de referencia, no páginas de lectura. Usa «Buscar para leer» para encontrar capítulos en otra fuente.' : 'Esta fuente solo ofrece metadatos. Usa «Buscar para leer» para encontrar capítulos en otra fuente.') : 'No hay capítulos disponibles en esta fuente.') + '</div>') +
      '</div>';

    // eventos
    const detailBack = $('#detailBack');
    if (detailBack) detailBack.onclick = () => nav(detailReturn, true);
    $$('.title-alternates [data-alt-title]').forEach((button) => button.onclick = () => nav('#/search?q=' + enc(button.dataset.altTitle)));
    const syn = $('#syn'), more = $('#moreBtn');
    if (more) more.onclick = () => {
      syn.classList.toggle('clamped');
      more.textContent = syn.classList.contains('clamped') ? 'Leer más' : 'Leer menos';
    };

    const libBtn = $('#libBtn');
    libBtn.onclick = () => {
      const list = API.store.get('km_library', []);
      const i = list.findIndex((x) => x.src === src && x.id === id);
      if (i >= 0) { list.splice(i, 1); libBtn.classList.remove('on'); toast('Quitado de la biblioteca'); }
      else {
        list.unshift({ src, id, title: m.title, cover: m.cover, type: m.type, status: m.status, added: Date.now() });
        libBtn.classList.add('on'); toast('Añadido a la biblioteca');
      }
      API.store.set('km_library', list);
    };

    const readBtn = $('#readBtn');
    if (readBtn) readBtn.onclick = () => {
      const target = nextRead || first;
      nav('#/read/' + src + '/' + enc(id) + '/' + enc(target.id));
    };
    const findBtn = $('#findBtn');
    if (findBtn) findBtn.onclick = () => openSourceFinder(m.title, src);

    const allCh = $('#allCh');
    if (allCh) allCh.onclick = (e) => { e.preventDefault(); openChapterSheet(chapters, src, id, readMap); };
    const mdChapterLang = $('#mdChapterLang');
    if (mdChapterLang) mdChapterLang.onchange = () => {
      S.settings.mangadexChapterLang = mdChapterLang.value;
      saveSettings();
      S.chapters.delete(cacheKey);
      viewDetail(src, id);
    };

    $('#chList').addEventListener('click', (e) => {
      const row = e.target.closest('[data-ch]');
      if (!row) return;
      nav('#/read/' + src + '/' + enc(id) + '/' + enc(row.dataset.ch));
    });
  }

  function chRowHTML(c, isRead) {
    return '<div class="ch-item' + (isRead ? ' read' : '') + '" data-ch="' + esc(c.id) + '">' +
      '<div class="ch-num">' + esc(c.num ? c.num : '•') + '</div>' +
      '<div class="ch-info"><b>' + esc(c.label || ('Cap. ' + c.num)) + '</b>' +
      '<span>' + [c.lang ? String(c.lang).toUpperCase() : '', scanGroup(c.group), c.date ? API.fmtDate(c.date) : ''].filter(Boolean).join(' · ') + '</span></div>' +
      '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></div>';
  }

  function openChapterSheet(chapters, src, id, readMap) {
    const rows = chapters.slice().reverse().map((c) => {
      const read = readMap[src + ':' + c.id];
      return '<button class="sheet-ch' + (read ? ' active' : '') + '" data-ch="' + esc(c.id) + '">' +
        '<b>' + esc(c.label || ('Cap. ' + c.num)) + '</b><span>' + (read ? 'Leído' : (c.date ? API.fmtDate(c.date) : '')) + '</span></button>';
    }).join('');
    openSheet('Capítulos · ' + chapters.length, rows, (root) => {
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ch]');
        if (!b) return;
        closeSheet();
        nav('#/read/' + src + '/' + enc(id) + '/' + enc(b.dataset.ch));
      });
    });
  }

  function openSourceFinder(title, currentSrc) {
    const others = API.SOURCES.filter((s) => !s.metaOnly && s.id !== currentSrc && (!s.adult || S.settings.adult));
    openSheet('Leer en otra fuente', '<p style="font-size:12px;color:var(--muted);margin:0 0 12px">Buscaremos «' + esc(title) + '» en:</p>' +
      others.map((s) => '<button class="sheet-ch" data-find="' + s.id + '"><b>' + esc(s.name) + '</b><span>' + esc(s.tag) + '</span></button>').join(''), (root) => {
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-find]');
        if (!b) return;
        closeSheet();
        S.settings.source = b.dataset.find;
        saveSettings();
        nav('#/search?q=' + enc(title));
        setTimeout(() => { const i = $('#q'); if (i) { i.value = title; } }, 120);
      });
    });
  }

  /* ---------------- lector ---------------- */
  async function viewReader(src, mangaId, chapterId) {
    if (S.readerResizeHandler) {
      window.removeEventListener('resize', S.readerResizeHandler);
      S.readerResizeHandler = null;
    }
    const provider = API.byId(src);
    const key = src + ':' + mangaId;
    const stableReaderPages = src === 'hitomi' || src === 'leermanhwas';
    topbar.classList.add('hidden');
    tabbar.classList.add('hidden');
    document.body.classList.add('reading');
    view.className = 'view no-pad';

    view.innerHTML = '<div class="reader' + (stableReaderPages ? ' reader-stable-pages' : '') + '"><div class="r-progress" id="rprog"></div>' +
      '<div class="r-top" id="rtop"><button class="icon-btn" id="rback"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>' +
      '<div class="t"><b id="rtitle">Cargando…</b><span id="rsub"></span></div>' +
      '<button class="icon-btn" id="rlist"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg></button></div>' +
      '<div class="r-page-ind" id="rind">1 / 1</div>' +
      '<div class="r-scroll" id="rscroll"><div style="padding:60px 20px;text-align:center;color:var(--muted)"><span class="spin"></span> Cargando capítulo…</div></div>' +
      '<div class="r-bar" id="rbar">' +
      '<button class="nav" id="rprev"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>' +
      '<div class="mid"><span id="rch">—</span><small id="rmeta"></small></div>' +
      '<button class="nav" id="rnext"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>' +
      '</div></div>';

    const readerRoot = $('.reader');
    const scroll = $('#rscroll');
    const prog = $('#rprog');
    const ind = $('#rind');
    const rtop = $('#rtop');
    const rbar = $('#rbar');
    let activeLoad = 0;
    let pageObserver = null;

    let chapters = S.chapters.get(key);
    if (!chapters || !chapters.length) {
      try {
        const d = await provider.detail(mangaId, src === 'mangadex' ? { chapterLang: S.settings.mangadexChapterLang || 'es' } : undefined);
        if (!readerRoot || !readerRoot.isConnected) return;
        S.detail.set(key, d);
        chapters = d.chapters || [];
        S.chapters.set(key, chapters);
      } catch (e) { chapters = []; }
    }
    if (!chapters.length) {
      scroll.innerHTML = emptyHTML('No hay capítulos', 'Esta fuente no devolvió capítulos para este título.');
      return;
    }
    let index = chapters.findIndex((c) => c.id === chapterId);
    if (index < 0) index = 0;

    const mangaTitle = (S.detail.get(key) && S.detail.get(key).manga.title) || '';

    async function loadChapter(i) {
      if (!readerRoot || !readerRoot.isConnected) return;
      if (S.readerResizeHandler) {
        window.removeEventListener('resize', S.readerResizeHandler);
        S.readerResizeHandler = null;
      }
      const loadId = ++activeLoad;
      if (pageObserver) { pageObserver.disconnect(); pageObserver = null; }
      scroll.onscroll = null;
      prog.style.width = '0%';
      ind.textContent = '0 / 0';
      index = i;
      const ch = chapters[index];
      if (!ch) return;
      $('#rtitle').textContent = mangaTitle || 'Leyendo';
      $('#rsub').textContent = ch.label + (scanGroup(ch.group) ? ' · ' + scanGroup(ch.group) : '');
      $('#rch').textContent = ch.label;
      $('#rmeta').textContent = 'Capítulo ' + (index + 1) + ' de ' + chapters.length;
      $('#rprev').disabled = index <= 0;
      $('#rnext').disabled = index >= chapters.length - 1;
      scroll.scrollTop = 0;
      scroll.innerHTML = '<div style="padding:80px 20px;text-align:center;color:var(--muted)"><span class="spin"></span> Cargando páginas…</div>';

      let pages = [];
      try {
        pages = await provider.pages(ch.id, mangaId, { saver: S.settings.saver }, ch);
        if (loadId !== activeLoad || !readerRoot.isConnected) return;
      } catch (e) {
        if (loadId !== activeLoad || !readerRoot.isConnected) return;
        scroll.innerHTML = emptyHTML('No se pudieron cargar las páginas', esc(provider.name || src) + ' · ' + esc(ch.label) + '. ' + esc(e && e.message ? e.message : 'Problema temporal de la fuente.')) +
          '<div style="text-align:center"><button class="chip" id="rretry">Reintentar</button> <button class="chip" id="rfind">Otra fuente</button></div>';
        const r = $('#rretry'); if (r) r.onclick = () => loadChapter(index);
        const f = $('#rfind'); if (f) f.onclick = () => openSourceFinder(mangaTitle, src);
        return;
      }
      if (!pages.length) {
        if (loadId !== activeLoad || !readerRoot.isConnected) return;
        scroll.innerHTML = emptyHTML('Capítulo sin páginas', esc(provider.name || src) + ' no devolvió imágenes para ' + esc(ch.label) + '.') +
          '<div style="text-align:center"><button class="chip" id="rretry">Reintentar</button> <button class="chip" id="rnext2">Siguiente capítulo</button></div>';
        const retry = $('#rretry'); if (retry) retry.onclick = () => loadChapter(index);
        const n = $('#rnext2'); if (n) n.onclick = () => { if (index < chapters.length - 1) loadChapter(index + 1); };
        return;
      }
      if (loadId !== activeLoad) return;
      $('#rsub').textContent = ch.label + (scanGroup(ch.group) ? ' · ' + scanGroup(ch.group) : '');

      const paged = S.settings.mode === 'paged';
      const total = pages.length;
      $('.reader').classList.toggle('paged', paged);
      scroll.innerHTML = '<div class="r-virtual" id="rvirtual"></div>';
      const virtual = $('#rvirtual');
      if (paged) virtual.style.width = (total * scroll.clientWidth) + 'px';
      const estimate = Math.max(120, scroll.clientWidth * 1.45);
      const heights = new Float64Array(total);
      const ratios = new Float32Array(total);
      const tree = new Float64Array(total + 1);
      heights.fill(estimate); ratios.fill(1.45);
      for (let k = 1; k <= total; k++) tree[k] = (k & -k) * estimate;
      let windowStart = -1, windowEnd = -1, imageFailures = 0, sourceFallbackShown = false;
      let imageQueue = [], activeImageLoads = 0, lastSavedPage = 0;
      const sumHeights = (end) => { let sum = 0; for (let k = end; k > 0; k -= k & -k) sum += tree[k]; return sum; };
      const findPageAt = (offset) => {
        let index = 0, accumulated = 0;
        for (let bit = 1 << Math.floor(Math.log2(Math.max(1, total))); bit; bit >>= 1) {
          const next = index + bit;
          if (next <= total && accumulated + tree[next] <= offset) { index = next; accumulated += tree[next]; }
        }
        return Math.max(0, Math.min(total - 1, index));
      };
      const setHeight = (pageIndex, value) => {
        const nextHeight = Math.max(120, value);
        const delta = nextHeight - heights[pageIndex];
        if (Math.abs(delta) < 1) return;
        heights[pageIndex] = nextHeight;
        for (let k = pageIndex + 1; k <= total; k += k & -k) tree[k] += delta;
      };
      const pageForScroll = () => paged
        ? Math.max(0, Math.min(total - 1, Math.round(scroll.scrollLeft / Math.max(1, scroll.clientWidth))))
        : findPageAt(scroll.scrollTop + Math.max(0, scroll.clientHeight * 0.35));

      function showPageFailure(img, pageIndex) {
        if (loadId !== activeLoad || !img.isConnected) return;
        img.dataset.loading = '0'; img.classList.remove('loading'); img.classList.add('failed');
        const slot = img.parentElement;
        let box = slot.querySelector('.r-page-error');
        if (!box) { imageFailures++; box = document.createElement('div'); box.className = 'r-page-error'; slot.appendChild(box); }
        box.innerHTML = '<p>No se pudo cargar la página ' + (pageIndex + 1) + ' de ' + total + '.</p><button type="button">Reintentar página</button>';
        box.querySelector('button').onclick = () => { img.dataset.loading = '0'; img.dataset.loaded = '0'; img.removeAttribute('src'); img.classList.remove('failed'); startPageLoad(img, pageIndex, true); };
        if (imageFailures >= 3 && !sourceFallbackShown) {
          sourceFallbackShown = true;
          const fallback = document.createElement('div'); fallback.className = 'r-end r-reader-fallback';
          fallback.innerHTML = '<p style="color:#ffb0bd;font-size:12px">Varias imágenes de esta versión no responden.</p><button class="chip" type="button">Buscar el título en otra fuente</button>';
          fallback.querySelector('button').onclick = () => openSourceFinder(mangaTitle, src);
          scroll.prepend(fallback);
        }
      }
      function startPageLoad(img, pageIndex, manual) {
        if (loadId !== activeLoad || !img.isConnected || img.dataset.loaded === '1' || img.dataset.loading === '1') return;
        const box = img.parentElement.querySelector('.r-page-error');
        if (box) { box.remove(); imageFailures = Math.max(0, imageFailures - 1); }
        img.classList.remove('failed', 'evicted'); img.classList.add('loading');
        img.dataset.loading = 'queued'; img.dataset.manualRetry = manual ? '1' : '0';
        imageQueue.push({ img, pageIndex }); pumpImageLoads();
      }
      function pumpImageLoads() {
        while (activeImageLoads < 3 && imageQueue.length) {
          const item = imageQueue.shift();
          if (!item.img.isConnected || item.img.dataset.loading !== 'queued') continue;
          activeImageLoads++; item.img.dataset.loading = '1'; item.img.dataset.retryCount = '0';
          const begin = () => {
            const img = item.img, pageIndex = item.pageIndex;
            if (loadId !== activeLoad || !img.isConnected) { activeImageLoads--; pumpImageLoads(); return; }
            img.onload = () => {
              if (loadId !== activeLoad) return;
              img.dataset.loading = '0'; img.dataset.loaded = '1';
              ratios[pageIndex] = img.naturalWidth ? img.naturalHeight / img.naturalWidth : ratios[pageIndex];
              const anchor = paged ? 0 : findPageAt(scroll.scrollTop);
              const before = heights[pageIndex]; setHeight(pageIndex, scroll.clientWidth * ratios[pageIndex]);
              if (!paged && pageIndex < anchor) scroll.scrollTop += heights[pageIndex] - before;
              img.style.aspectRatio = img.naturalWidth + ' / ' + img.naturalHeight;
              img.classList.remove('loading', 'failed', 'evicted'); img.classList.add('loaded');
              if (item.img.dataset.manualRetry === '1') imageFailures = Math.max(0, imageFailures - 1);
              activeImageLoads--; renderWindow(); updateReaderState(); pumpImageLoads();
            };
            img.onerror = () => {
              const attempts = Number(img.dataset.retryCount || 0);
              if (attempts < 2) {
                img.dataset.retryCount = String(attempts + 1);
                setTimeout(() => { if (loadId === activeLoad && img.isConnected) { img.removeAttribute('src'); img.src = imgSrc(img.dataset.src); } else { activeImageLoads--; pumpImageLoads(); } }, 300 * (attempts + 1));
                return;
              }
              if (!img.dataset.fallbackTried && typeof provider.pageFallback === 'function') {
                img.dataset.fallbackTried = '1';
                Promise.resolve(provider.pageFallback(ch.id, pageIndex)).then((url) => {
                  if (loadId !== activeLoad || !img.isConnected) { activeImageLoads--; pumpImageLoads(); return; }
                  if (url && url !== img.dataset.src) { img.dataset.src = url; img.dataset.retryCount = '0'; img.removeAttribute('src'); img.src = imgSrc(url); }
                  else { showPageFailure(img, pageIndex); activeImageLoads--; pumpImageLoads(); }
                }).catch(() => { showPageFailure(img, pageIndex); activeImageLoads--; pumpImageLoads(); });
                return;
              }
              showPageFailure(img, pageIndex); activeImageLoads--; pumpImageLoads();
            };
            img.src = imgSrc(img.dataset.src);
          };
          begin();
        }
      }
      function makeSlot(pageIndex) {
        const slot = document.createElement('div'); slot.className = 'r-slot'; slot.dataset.index = String(pageIndex);
        slot.style.height = (paged ? scroll.clientHeight : heights[pageIndex]) + 'px';
        if (paged) { slot.style.width = scroll.clientWidth + 'px'; slot.style.left = (pageIndex * scroll.clientWidth) + 'px'; }
        const img = document.createElement('img');
        img.className = 'r-page loading'; img.dataset.src = pages[pageIndex]; img.dataset.loaded = '0'; img.dataset.loading = '0';
        img.alt = 'Página ' + (pageIndex + 1) + ' de ' + total; img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
        slot.appendChild(img);
        if (paged) img.style.height = Math.max(120, scroll.clientHeight - 110) + 'px';
        return slot;
      }
      function renderWindow() {
        if (loadId !== activeLoad || !virtual.isConnected) return;
        const current = pageForScroll();
        const start = paged ? Math.max(0, current - 2) : Math.max(0, current - 7);
        const end = Math.min(total, start + (paged ? 7 : 20));
        if (start === windowStart && end === windowEnd) {
          const top = virtual.querySelector('.r-vspace.top'), bottom = virtual.querySelector('.r-vspace.bottom');
          if (top) { if (paged) top.style.width = '0px'; else top.style.height = sumHeights(start) + 'px'; }
          if (bottom) { if (paged) bottom.style.width = '0px'; else bottom.style.height = (sumHeights(total) - sumHeights(end)) + 'px'; }
          virtual.querySelectorAll('.r-slot').forEach((slot) => { const k = Number(slot.dataset.index); if (!paged) slot.style.height = heights[k] + 'px'; });
          return;
        }
        windowStart = start; windowEnd = end;
        const horizontalAnchor = paged ? scroll.scrollLeft : 0;
        const reusableSlots = new Map();
        virtual.querySelectorAll('.r-slot').forEach((slot) => {
          const pageIndex = Number(slot.dataset.index);
          if (Number.isInteger(pageIndex) && pageIndex >= start && pageIndex < end) reusableSlots.set(pageIndex, slot);
        });
        const fragment = document.createDocumentFragment();
        const top = document.createElement('div'); top.className = 'r-vspace top';
        if (paged) top.style.width = '0px'; else top.style.height = sumHeights(start) + 'px';
        fragment.appendChild(top);
        for (let k = start; k < end; k++) {
          const slot = reusableSlots.get(k) || makeSlot(k);
          if (!paged) slot.style.height = heights[k] + 'px';
          else { slot.style.width = scroll.clientWidth + 'px'; slot.style.left = (k * scroll.clientWidth) + 'px'; }
          fragment.appendChild(slot);
        }
        const bottom = document.createElement('div'); bottom.className = 'r-vspace bottom';
        if (paged) bottom.style.width = '0px'; else bottom.style.height = (sumHeights(total) - sumHeights(end)) + 'px';
        fragment.appendChild(bottom);
        const endPanel = document.createElement('div'); endPanel.className = 'r-end';
        endPanel.innerHTML = '<h3>Fin del capítulo ' + esc(ch.num || '') + '</h3><p>' + esc(ch.label) + '</p>' +
          (index < chapters.length - 1
            ? '<button class="btn btn-primary r-end-next" id="rEndNext"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>Siguiente capítulo</button>'
            : '<p style="color:var(--accent);font-weight:800">Has llegado al último capítulo</p>') +
          '<button class="btn btn-ghost" style="width:100%;max-width:320px;margin-top:6px" id="rEndBack">Volver al detalle</button>';
        fragment.appendChild(endPanel); virtual.replaceChildren(fragment);
        if (paged) scroll.scrollLeft = horizontalAnchor;
        virtual.querySelectorAll('.r-page').forEach((img) => startPageLoad(img, Number(img.parentElement.dataset.index), false));
        const back = $('#rEndBack'); if (back) back.onclick = () => nav('#/manga/' + src + '/' + enc(mangaId), true);
      }
      function updateReaderState() {
        if (loadId !== activeLoad) return;
        const current = pageForScroll();
        const page = current + 1;
        const percent = total > 1 ? Math.round((current / (total - 1)) * 100) : 100;
        prog.style.width = percent + '%'; ind.textContent = page + ' / ' + total;
        const hideChrome = paged ? scroll.scrollLeft > 20 : scroll.scrollTop > 40;
        rtop.classList.toggle('hide', hideChrome); rbar.classList.toggle('hide', hideChrome); ind.classList.toggle('hide', hideChrome);
        const next = $('#rEndNext'); if (next) next.classList.toggle('show', page === total);
        if (page !== lastSavedPage) { lastSavedPage = page; saveProgress(ch, index, total, page); }
        if (page === total) {
          const progress = API.store.get('km_progress', {}), k = src + ':' + mangaId;
          if (progress[k]) { progress[k].finished = true; API.store.set('km_progress', progress); }
        }
      }
      const onScroll = () => { renderWindow(); updateReaderState(); };
      scroll.onscroll = onScroll;
      if (paged) scroll.addEventListener('touchend', () => {
        const page = Math.round(scroll.scrollLeft / Math.max(1, scroll.clientWidth));
        scroll.scrollTo({ left: page * scroll.clientWidth, behavior: 'smooth' });
      }, { passive: true });
      scroll.onclick = (event) => {
        if (event.target.closest('#rEndNext')) { if (index < chapters.length - 1) { saveProgress(ch, index, total, total); loadChapter(index + 1); } return; }
        if (!event.target.closest('.r-page')) return;
        const hide = !rbar.classList.contains('hide');
        rtop.classList.toggle('hide', hide); rbar.classList.toggle('hide', hide); ind.classList.toggle('hide', hide);
      };
      const resizePageImages = () => {
        if (!paged) {
          for (let k = 0; k < total; k++) setHeight(k, Math.max(120, scroll.clientWidth * ratios[k]));
        }
        windowStart = -1; renderWindow(); updateReaderState();
      };
      if (S.readerResizeHandler) window.removeEventListener('resize', S.readerResizeHandler);
      S.readerResizeHandler = resizePageImages; window.addEventListener('resize', resizePageImages);
      const read = API.store.get('km_read', {}); read[src + ':' + ch.id] = Date.now(); API.store.set('km_read', read);
      saveProgress(ch, index, total, 1); lastSavedPage = 1;
      renderWindow(); updateReaderState();
    }

    function saveProgress(ch, idx, total, page) {
      const all = API.store.get('km_progress', {});
      const k = src + ':' + mangaId;
      const prev = all[k] || {};
      all[k] = {
        src, mangaId, title: mangaTitle, cover: (S.detail.get(k) && S.detail.get(k).manga.cover) || prev.cover || '',
        chapterId: ch.id, num: ch.num, label: ch.label, page, total, index: idx,
        at: Date.now()
      };
      API.store.set('km_progress', all);
    }

    $('#rback').onclick = () => nav('#/manga/' + src + '/' + enc(mangaId), true);
    $('#rlist').onclick = () => {
      const read = API.store.get('km_read', {});
      openSheet('Capítulos', chapters.slice().reverse().map((c) =>
        '<button class="sheet-ch' + (c.id === chapters[index].id ? ' active' : '') + '" data-jump="' + esc(c.id) + '">' +
        '<b>' + esc(c.label) + '</b><span>' + (read[src + ':' + c.id] ? 'Leído' : (c.group || '')) + '</span></button>'
      ).join(''), (root) => {
        root.addEventListener('click', (e) => {
          const b = e.target.closest('[data-jump]');
          if (!b) return;
          closeSheet();
          const j = chapters.findIndex((c) => c.id === b.dataset.jump);
          if (j >= 0) loadChapter(j);
        });
      });
    };
    $('#rprev').onclick = () => { if (index > 0) loadChapter(index - 1); };
    $('#rnext').onclick = () => { if (index < chapters.length - 1) loadChapter(index + 1); };

    await loadChapter(index);
  }

  /* ---------------- biblioteca ---------------- */
  async function viewLibrary() {
    const lib = API.store.get('km_library', []).filter((item) => {
      const source = API.SOURCES.find((entry) => entry.id === item.src);
      return !source || !source.adult || S.settings.adult;
    });
    const prog = API.store.get('km_progress', {});
    const reading = Object.keys(prog).map((k) => prog[k]).filter((item) => {
      const source = API.SOURCES.find((entry) => entry.id === item.src);
      return !source || !source.adult || S.settings.adult;
    }).sort((a, b) => b.at - a.at).slice(0, 6);

    view.innerHTML = '<div class="page-title">Biblioteca</div><p class="page-sub">Tu colección y tu progreso</p>' +
      (reading.length ? '<div class="sec-head"><h2><span class="dot"></span>Continuar leyendo</h2></div>' +
        reading.map((p) => {
          const pct = p.total ? Math.round((p.page / p.total) * 100) : 0;
          return '<a class="ch-item" style="border-radius:16px;border:1px solid var(--line);margin-bottom:8px;background:rgba(255,255,255,.03)" href="#/read/' + p.src + '/' + enc(p.mangaId) + '/' + enc(p.chapterId) + '">' +
            '<div class="ch-num" style="background:linear-gradient(140deg,#2a2140,#1a1526);overflow:hidden;padding:0">' + imgTag(p.cover, 'style="width:100%;height:100%;object-fit:cover"', '') + '</div>' +
            '<div class="ch-info"><b>' + esc(p.title || 'Sin título') + '</b><span>' + esc(p.label || '') + ' · ' + pct + '%</span>' +
            '<div style="height:3px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:6px;overflow:hidden"><i style="display:block;height:100%;width:' + pct + '%;background:var(--grad)"></i></div></div>' +
            '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></a>';
        }).join('') : '') +
      '<div class="sec-head"><h2><span class="dot"></span>Guardados</h2><span style="font-size:11.5px;color:var(--muted)">' + lib.length + '</span></div>' +
      (lib.length ? '<div class="grid">' + lib.map(cardHTML).join('') + '</div>'
        : emptyHTML('Tu biblioteca está vacía', 'Toca el marcador en cualquier título para guardarlo aquí.'));
  }

  /* ---------------- ajustes ---------------- */
  async function viewSettings() {
    const s = S.settings;
    const adultSources = API.SOURCES.filter((x) => x.adult);
    const regularSources = API.SOURCES.filter((x) => !x.adult);
    const accents = [['pink', '#ff6ba8'], ['violet', '#a06bff'], ['cyan', '#62c8c1'], ['sunset', '#ff9f6b']];
    view.innerHTML = '<div class="page-title">Ajustes</div><p class="page-sub">Personaliza tu experiencia</p>' +
      '<div class="sec-head"><h2><span class="dot"></span>Fuente por defecto</h2></div>' +
      '<div class="sources" style="margin-bottom:4px">' + regularSources.map((x) =>
        '<button class="src-pill' + (x.id === s.source ? ' active' : '') + '" data-def="' + x.id + '">' +
        '<span class="ico" style="background:' + x.color + '">' + esc(x.name.charAt(0)) + '</span>' + esc(x.name) + '<small>' + esc(x.tag) + '</small></button>').join('') + '</div>' +
      '<div class="set-group">' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></div>' +
      '<div class="tx"><b>Modo de lectura</b><span>' + (s.mode === 'paged' ? 'Página a página' : 'Desplazamiento vertical') + '</span></div>' +
      '<button class="chip" id="modeBtn">Cambiar</button></div>' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1116 0"/><path d="M12 12l4-3"/></svg></div>' +
      '<div class="tx"><b>Datos ligeros</b><span>Imágenes de menor peso en MangaDex</span></div>' +
      '<button class="switch' + (s.saver ? ' on' : '') + '" id="saverSw"></button></div>' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 2"/></svg></div>' +
      '<div class="tx"><b>Color de acento</b><span>Elige el tono de la app</span></div></div>' +
      '<div class="accents" id="accWrap">' + accents.map(([k, c]) =>
        '<button class="acc' + (s.accent === k ? ' active' : '') + '" data-acc="' + k + '" style="background:' + c + '"></button>').join('') + '</div>' +
      '</div>' +
      '<div class="sec-head"><h2><span class="dot"></span>Secciones visibles</h2></div>' +
      '<div class="set-group">' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM8 9h8M8 13h6"/></svg></div>' +
      '<div class="tx"><b>Mostrar Manga</b><span>Inicio, catálogo, géneros y biblioteca</span></div>' +
      '<button class="switch' + (s.showManga !== false ? ' on' : '') + '" id="showMangaSw" aria-label="Mostrar Manga"></button></div>' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/></svg></div>' +
      '<div class="tx"><b>Mostrar Anime</b><span>Oculta o muestra la categoría y sus accesos</span></div>' +
      '<button class="switch' + (s.showAnime !== false ? ' on' : '') + '" id="showAnimeSw" aria-label="Mostrar Anime"></button></div>' +
      '</div>' +
      '<div class="sec-head"><h2><span class="dot"></span>Reproductor Anime</h2></div>' +
      '<div class="set-group">' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/></svg></div>' +
      '<div class="tx"><b>Motor preferido</b><span>' + (s.animePlayer === 'webview' ? 'WebView · embeds del servidor' : 'ExoPlayer · enlaces directos') + '</span></div></div>' +
      '<div class="chips anime-setting-chips" id="animeEngineChips">' +
      '<button class="chip' + (s.animePlayer !== 'webview' ? ' active' : '') + '" data-anime-engine="exo">ExoPlayer</button>' +
      '<button class="chip' + (s.animePlayer === 'webview' ? ' active' : '') + '" data-anime-engine="webview">WebView</button></div>' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><path d="M12 3l8 4v5c0 5-3.4 8-8 9-4.6-1-8-4-8-9V7z"/><path d="M8 12h8"/></svg></div>' +
      '<div class="tx"><b>Filtrar ventanas y anuncios conocidos</b><span>Bloquea pop-ups y dominios de anuncios identificados; no puede quitar anuncios integrados en el video</span></div>' +
      '<button class="switch' + (s.animeBlockAds !== false ? ' on' : '') + '" id="animeBlockSw" aria-label="Filtrar ventanas y anuncios"></button></div>' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1116 0"/><path d="M12 12l4-3"/></svg></div>' +
      '<div class="tx"><b>Modo ligero Anime</b><span>Menos tarjetas y animaciones para ahorrar memoria y datos</span></div>' +
      '<button class="switch' + (s.animeLite ? ' on' : '') + '" id="animeLiteSw" aria-label="Activar modo ligero Anime"></button></div>' +
      '</div>' +
      '<div class="set-group">' +
      '<div class="set-item" id="clearCache"><div class="ic"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg></div>' +
      '<div class="tx"><b>Borrar caché</b><span>Libera datos temporales</span></div>' +
      '<svg viewBox="0 0 24 24" style="color:var(--muted)"><path d="M9 6l6 6-6 6"/></svg></div>' +
      '<div class="set-item" id="clearAnimeCache"><div class="ic"><svg viewBox="0 0 24 24"><path d="M4 7h16M8 7V5h8v2M6 7l1 13h10l1-13M9 11v5M15 11v5"/></svg></div>' +
      '<div class="tx"><b>Limpiar datos temporales Anime</b><span>Vacía resultados y enlaces resueltos en caché</span></div>' +
      '<svg viewBox="0 0 24 24" style="color:var(--muted)"><path d="M9 6l6 6-6 6"/></svg></div>' +
      '<div class="set-item" id="clearProg"><div class="ic"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1018 0 9 9 0 00-18 0z"/><path d="M12 7v5l3 2"/></svg></div>' +
      '<div class="tx"><b>Reiniciar progreso</b><span>Marca todos los capítulos como no leídos</span></div>' +
      '<svg viewBox="0 0 24 24" style="color:var(--muted)"><path d="M9 6l6 6-6 6"/></svg></div>' +
      '</div>' +
      '<div class="about"><b>KawaiiManga</b> <button type="button" class="version-trigger" id="appVersion">1.0.22</button><br>Fuentes: ' + regularSources.map((x) => esc(x.name)).join(' · ') + ' · Anime (7 proveedores)<br>' +
      'Todo el contenido pertenece a sus respectivos autores y sitios.</div>';

    const versionTrigger = $('#appVersion');
    if (versionTrigger) {
      let holdTimer = 0;
      const clearHold = () => { clearTimeout(holdTimer); holdTimer = 0; };
      versionTrigger.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        clearHold();
        holdTimer = setTimeout(openAdvancedOptions, 2200);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => versionTrigger.addEventListener(name, clearHold));
      versionTrigger.addEventListener('contextmenu', (event) => event.preventDefault());
    }

    $$('[data-def]').forEach((b) => b.onclick = () => {
      S.settings.source = b.dataset.def; saveSettings();
      $$('[data-def]').forEach((x) => x.classList.toggle('active', x === b));
      toast('Fuente: ' + srcName(b.dataset.def));
    });
    $('#modeBtn').onclick = () => {
      S.settings.mode = S.settings.mode === 'paged' ? 'vertical' : 'paged';
      saveSettings();
      $('#modeBtn').parentNode.querySelector('span').textContent = S.settings.mode === 'paged' ? 'Página a página' : 'Desplazamiento vertical';
      toast('Modo: ' + (S.settings.mode === 'paged' ? 'página a página' : 'vertical'));
    };
    $('#saverSw').onclick = (e) => {
      S.settings.saver = !S.settings.saver; saveSettings();
      e.currentTarget.classList.toggle('on', S.settings.saver);
    };
    // Las opciones avanzadas se abren manteniendo pulsada la versión en esta pantalla.
    $('#showMangaSw').onclick = () => {
      S.settings.showManga = S.settings.showManga === false;
      saveSettings(); applyCategoryTabs();
      $('#showMangaSw').classList.toggle('on', S.settings.showManga);
      toast(S.settings.showManga ? 'Sección Manga visible' : 'Sección Manga oculta');
    };
    $('#showAnimeSw').onclick = () => {
      S.settings.showAnime = S.settings.showAnime === false;
      saveSettings(); applyCategoryTabs();
      $('#showAnimeSw').classList.toggle('on', S.settings.showAnime);
      toast(S.settings.showAnime ? 'Sección Anime visible' : 'Sección Anime oculta');
    };
    $$('[data-anime-engine]').forEach((b) => b.onclick = () => {
      S.settings.animePlayer = b.dataset.animeEngine === 'webview' ? 'webview' : 'exo';
      saveSettings();
      $$('[data-anime-engine]').forEach((x) => x.classList.toggle('active', x === b));
      const label = S.settings.animePlayer === 'webview' ? 'WebView' : 'ExoPlayer';
      $('#animeEngineChips').parentNode.querySelector('.tx span').textContent = label + (label === 'WebView' ? ' · embeds del servidor' : ' · enlaces directos');
      toast('Reproductor Anime: ' + label);
    });
    $('#animeBlockSw').onclick = (e) => {
      S.settings.animeBlockAds = S.settings.animeBlockAds === false;
      saveSettings(); e.currentTarget.classList.toggle('on', S.settings.animeBlockAds);
      if (window.AnimeHTTP && window.AnimeHTTP.setWebProtectionEnabled) {
        window.AnimeHTTP.setWebProtectionEnabled(S.settings.animeBlockAds && location.hash.indexOf('/anime/watch/') >= 0);
      }
      toast(S.settings.animeBlockAds ? 'Filtro de ventanas activado' : 'Filtro de ventanas desactivado');
    };
    $('#animeLiteSw').onclick = (e) => {
      S.settings.animeLite = !S.settings.animeLite; saveSettings(); applyCategoryTabs();
      e.currentTarget.classList.toggle('on', S.settings.animeLite);
      toast(S.settings.animeLite ? 'Modo ligero activado' : 'Modo ligero desactivado');
    };
    $$('[data-acc]').forEach((b) => b.onclick = () => {
      S.settings.accent = b.dataset.acc; saveSettings(); applyAccent();
      $$('[data-acc]').forEach((x) => x.classList.toggle('active', x === b));
    });
    $('#clearCache').onclick = () => {
      S.home.clear(); S.detail.clear(); API.clearCache();
      if (window.NativeHTTP && window.NativeHTTP.clearImageCache) window.NativeHTTP.clearImageCache();
      toast('Caché borrada');
    };
    $('#clearAnimeCache').onclick = () => {
      if (window.AnimeAPI && window.AnimeAPI.clearCache) window.AnimeAPI.clearCache();
      if (window.KawaiiAnimeApp && window.KawaiiAnimeApp.clearCache) window.KawaiiAnimeApp.clearCache();
      if (window.AnimeHTTP && window.AnimeHTTP.clearResolvedCache) window.AnimeHTTP.clearResolvedCache();
      toast('Datos temporales Anime borrados');
    };
    $('#clearProg').onclick = () => { API.store.del('km_read'); API.store.del('km_progress'); toast('Progreso reiniciado'); };
  }

  function applyAccent() {
    const map = {
      pink: ['#ff6ba8', '#a06bff', 'linear-gradient(135deg,#ff6ba8 0%,#b06bff 55%,#7a6bff 100%)'],
      violet: ['#a06bff', '#6b8bff', 'linear-gradient(135deg,#a06bff 0%,#7a6bff 55%,#5a8bff 100%)'],
      cyan: ['#62c8c1', '#6b9bff', 'linear-gradient(135deg,#62c8c1 0%,#6b9bff 55%,#7a6bff 100%)'],
      sunset: ['#ff9f6b', '#ff6ba8', 'linear-gradient(135deg,#ff9f6b 0%,#ff6ba8 55%,#b06bff 100%)']
    };
    const a = map[S.settings.accent] || map.pink;
    document.documentElement.style.setProperty('--accent', a[0]);
    document.documentElement.style.setProperty('--accent2', a[1]);
    document.documentElement.style.setProperty('--grad', a[2]);
  }

  /* ---------------- sheet ---------------- */
  let sheetHandler = null;
  function openSheet(title, html, bind) {
    $('#sheetTitle').textContent = title;
    const body = $('#sheetBody');
    body.innerHTML = html;
    const wrap = $('#sheetWrap');
    wrap.classList.add('open');
    wrap.setAttribute('aria-hidden', 'false');
    if (sheetHandler) { sheetHandler.remove(); sheetHandler = null; }
    if (bind) { sheetHandler = { remove: () => {} }; bind(body); }
  }
  function closeSheet() {
    const wrap = $('#sheetWrap');
    wrap.classList.remove('open');
    wrap.setAttribute('aria-hidden', 'true');
  }
  $$('[data-sheet-close]').forEach((b) => b.onclick = closeSheet);

  function toggleAdultAccess() {
    const adultSources = API.SOURCES.filter((source) => source.adult);
    if (!adultSources.length) return;
    if (S.settings.adult) {
      openSheet('Contenido sensible', '<p style="font-size:13px;line-height:1.6">Las fuentes sensibles están habilitadas en este dispositivo.</p><button class="btn btn-primary" id="adultDisable" style="width:100%">Desactivar y ocultar</button><button class="btn btn-ghost" id="adultKeep" style="width:100%;margin-top:8px">Cancelar</button>', (root) => {
        $('#adultDisable', root).onclick = () => {
          S.settings.adult = false;
          if ((API.byId(S.settings.source) || {}).adult) S.settings.source = (API.SOURCES.find((source) => !source.adult) || { id: 'mangadex' }).id;
          saveSettings(); adultSources.forEach((source) => S.home.delete(source.id)); closeSheet(); render(); toast('Fuentes sensibles ocultas');
        };
        $('#adultKeep', root).onclick = closeSheet;
      });
      return;
    }
    openSheet('Contenido sensible', '<p style="font-size:13px;line-height:1.6;color:var(--text)">Las fuentes adicionales pueden mostrar material sexual explícito. Solo continúa si tienes la edad legal requerida donde vives.</p><p style="font-size:12px;line-height:1.5;color:var(--muted)">La app guarda tu elección localmente; no verifica edad ni identidad. Es una preferencia visual, no un control parental ni una barrera de seguridad.</p><button class="btn btn-primary" id="adultAccept" style="width:100%;margin-top:8px">Tengo edad legal y acepto</button><button class="btn btn-ghost" id="adultCancel" style="width:100%;margin-top:8px">Cancelar</button>', (root) => {
      $('#adultAccept', root).onclick = () => { S.settings.adult = true; if (adultSources.some((source) => source.id === 'hitomi')) S.settings.source = 'hitomi'; saveSettings(); adultSources.forEach((source) => S.home.delete(source.id)); closeSheet(); if (parseHash().parts[0] === 'settings') nav('#/home'); else render(); toast('Fuentes adicionales habilitadas'); };
      $('#adultCancel', root).onclick = closeSheet;
    });
  }

  function openAdditionalProviders(onSelect) {
    const sources = API.SOURCES.filter((source) => source.adult);
    if (!sources.length) return;
    if (!S.settings.adult) { openAdvancedOptions(); return; }
    const rows = sources.map((source) => '<div class="adult-provider-item"><button class="sheet-ch additional-provider-row" data-additional-source="' + esc(source.id) + '"><span class="additional-provider-icon">···</span><b>' + esc(source.name) + '</b><span>+18 · usar</span></button>' + (source.configureKey ? '<button class="chip" data-config-adult="' + esc(source.id) + '">Configurar API key</button>' : '') + '</div>').join('');
    openSheet('Proveedores adicionales', '<p class="additional-provider-note"><b>Contenido +18.</b> Fuente separada; no se mezcla en «Todas las fuentes». La app no verifica edad ni sustituye controles parentales.</p>' + rows, (root) => {
      $$('[data-additional-source]', root).forEach((button) => { button.onclick = () => onSelect(button.dataset.additionalSource); });
      $$('[data-config-adult]', root).forEach((button) => { button.onclick = () => configureAdultSource(button.dataset.configAdult); });
    });
  }

  function configureAdultSource(sourceId) {
    const provider = API.byId(sourceId);
    if (!provider.adult || !provider.configureKey || typeof provider.setApiKey !== 'function') return;
    openSheet('Credencial de ' + provider.name,
      '<p style="font-size:12px;line-height:1.55;color:var(--muted)">La API exige una credencial propia para mostrar galerías. No incluyas claves de terceros. Si la guardas, quedará en el almacenamiento local de esta app y no estará cifrada.</p>' +
      '<input id="adultProviderKey" type="password" autocomplete="off" placeholder="API key · o User <token>" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--text)">' +
      '<button class="btn btn-primary" id="saveAdultProviderKey" style="width:100%;margin-top:10px">Guardar en este dispositivo</button>' +
      '<button class="btn btn-ghost" id="clearAdultProviderKey" style="width:100%;margin-top:8px">Borrar credencial guardada</button>', (root) => {
        $('#saveAdultProviderKey', root).onclick = () => {
          const value = $('#adultProviderKey', root).value.trim();
          if (!value) { toast('Introduce una API key válida'); return; }
          provider.setApiKey(value); closeSheet(); toast('Credencial guardada localmente');
        };
        $('#clearAdultProviderKey', root).onclick = () => { provider.setApiKey(''); closeSheet(); toast('Credencial eliminada'); };
      });
  }

  function selectAdultProvider(sourceId) {
    const provider = API.byId(sourceId);
    if (!provider.adult || !S.settings.adult) { closeSheet(); openAdvancedOptions(); return; }
    const { parts, params } = parseHash();
    S.settings.source = sourceId;
    saveSettings();
    S.home.delete(sourceId);
    closeSheet();
    if (parts[0] === 'search') { S.searchAll = false; render(); return; }
    if (parts[0] === 'catalog') {
      const query = ['src=' + enc(sourceId), params.type ? 'type=' + enc(params.type) : '', params.genre ? 'genre=' + enc(params.genre) : '', params.order ? 'order=' + enc(params.order) : ''].filter(Boolean).join('&');
      const hash = '#/catalog?' + query;
      if (hash === location.hash) render(); else nav(hash);
      return;
    }
    if (parts[0] === 'genres') { const hash = '#/genres?src=' + enc(sourceId); if (hash === location.hash) render(); else nav(hash); return; }
    if (location.hash === '#/home') render(); else nav('#/home');
  }

  function openAdvancedOptions() {
    const adultSources = API.SOURCES.filter((source) => source.adult);
    if (!adultSources.length) return;
    const rows = adultSources.map((source) => '<div class="adult-provider-item"><button class="sheet-ch advanced-provider-row" data-advanced-provider="' + esc(source.id) + '"><span class="additional-provider-icon">···</span><b>' + (S.settings.adult ? esc(source.name) : 'Proveedor opcional') + '</b><span>' + (S.settings.adult ? 'Usar' : 'Activar') + '</span></button>' + (S.settings.adult && source.configureKey ? '<button class="chip" data-config-adult="' + esc(source.id) + '">Configurar API key</button>' : '') + '</div>').join('');
    const note = '<p class="additional-provider-note"><b>Proveedores adicionales</b><br>Las fuentes sensibles se mantienen fuera de las listas principales y de las búsquedas combinadas.</p>';
    const warning = '<p class="advanced-adult-note">+18: puede aparecer material sexual explícito. Solo para personas con la edad legal requerida. La app no verifica edad ni es un control parental.</p>';
    const disable = S.settings.adult ? '<button class="btn btn-ghost" id="advancedDisableAdult" style="width:100%;margin-top:10px">Desactivar completamente y ocultar</button>' : '';
    openSheet('Opciones avanzadas', note + '<div class="sec-head"><h2><span class="dot"></span>Proveedores adicionales</h2></div>' + rows + warning + disable, (root) => {
      $$('[data-advanced-provider]', root).forEach((button) => {
        button.onclick = () => {
          if (!S.settings.adult) { closeSheet(); toggleAdultAccess(); }
          else selectAdultProvider(button.dataset.advancedProvider);
        };
      });
      $$('[data-config-adult]', root).forEach((button) => { button.onclick = () => configureAdultSource(button.dataset.configAdult); });
      const disableButton = $('#advancedDisableAdult', root);
      if (disableButton) disableButton.onclick = () => {
        S.settings.adult = false;
        if (API.byId(S.settings.source).adult) S.settings.source = 'mangadex';
        saveSettings(); adultSources.forEach((source) => S.home.delete(source.id));
        closeSheet(); render(); toast('Proveedor adicional desactivado y oculto');
      };
    });
  }

  /* ---------------- navegación global ---------------- */
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-adult-disable]')) { toggleAdultAccess(); return; }
    if (e.target.closest('[data-additional-providers]')) { openAdditionalProviders(selectAdultProvider); return; }
    const s = e.target.closest('[data-source]');
    if (s) {
      S.settings.source = s.dataset.source;
      saveSettings();
      const { parts } = parseHash();
      if (parts[0] === 'catalog') nav('#/catalog?src=' + s.dataset.source);
      else if (parts[0] === 'genres') nav('#/genres?src=' + s.dataset.source);
      else { S.home.delete(s.dataset.source); render(); }
      return;
    }
    const a = e.target.closest('a[href^="#/"]');
    if (a) { e.preventDefault(); nav(a.getAttribute('href')); }
  });

  $('#btnSearch').onclick = () => nav(S.settings.showManga === false && S.settings.showAnime !== false ? '#/anime/search' : '#/search');
  $('#btnLibrary').onclick = () => nav('#/library');

  window.addEventListener('online', () => $('#netbar').classList.remove('show'));
  window.addEventListener('offline', () => $('#netbar').classList.add('show'));

  window.__back = function () {
    if ($('#sheetWrap').classList.contains('open')) { closeSheet(); return; }
    const current = parseHash();
    if (current.parts[0] === 'read') {
      nav('#/manga/' + current.parts[1] + '/' + current.parts.slice(2, -1).join('/'), true);
      return;
    }
    if (current.parts[0] === 'manga') {
      const src = current.parts[1];
      const id = decodeURIComponent(current.parts.slice(2).join('/'));
      const previous = S.returnRoute.get(src + ':' + id);
      if (previous) { nav(previous, true); return; }
      if (history.length > 1) { history.back(); return; }
    } else if (current.parts[0] === 'search' || current.parts[0] === 'catalog' || current.parts[0] === 'genres' || current.parts[0] === 'library') {
      nav('#/home');
      return;
    } else if (S.stack.length > 1) {
      S.stack.pop(); history.back(); return;
    }
    if (window.NativeHTTP && window.NativeHTTP.exit) window.NativeHTTP.exit();
  };

  /* ---------------- arranque ---------------- */
  function boot() {
    applyAccent();
    if (!location.hash) location.replace('#/home');
    render();
    setTimeout(() => splash.classList.add('hide'), 900);
    setTimeout(() => { if (splash.parentNode) splash.remove(); }, 1600);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
