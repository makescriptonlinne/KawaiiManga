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
  const OFFLINE_SUPPORTED = new Set(['mangadex', 'manhwaweb', 'mangapill', 'hitomi', 'leermanhwas', 'nhentai']);
  let offlineRequestSequence = 0;
  const offlinePending = new Map();
  window.__kmOfflineResolve = (id, value) => {
    const pending = offlinePending.get(id);
    if (!pending) return;
    offlinePending.delete(id);
    if (value && value.ok) pending.resolve(value);
    else pending.reject(new Error((value && value.error) || 'Falló la operación de almacenamiento offline'));
  };
  window.__kmOfflineProgress = (id, done, total) => {
    const button = $('#rdownload');
    if (button && button.dataset.request === id) button.textContent = 'Guardando ' + done + '/' + total;
    const queued = S.downloadQueue && S.downloadQueue.find((job) => job.requestId === id);
    if (queued) { queued.done = Number(done) || 0; queued.total = Number(total) || 0; paintOfflineQueue(); }
  };
  function offlineCall(method, ...args) {
    const bridge = window.NativeHTTP;
    if (!bridge || typeof bridge[method] !== 'function') return Promise.reject(new Error('El almacenamiento privado de Android no está disponible'));
    const id = 'off' + (++offlineRequestSequence) + '_' + Date.now();
    const promise = new Promise((resolve, reject) => {
      offlinePending.set(id, { resolve, reject, method });
      try { bridge[method](id, ...args); }
      catch (error) { offlinePending.delete(id); reject(error); }
      const timeout = method === 'offlineSave' ? 60 * 60 * 1000 : 60000;
      setTimeout(() => { if (offlinePending.delete(id)) { try { if (method === 'offlineSave') bridge.offlineCancel(id); } catch (_) {} reject(new Error('La operación tardó demasiado y se canceló')); } }, timeout);
    });
    promise.requestId = id;
    return promise;
  }
  function recordReaderMetric(kind, durationMs) {
    if (S.settings.readerDiagnostics !== true || !['pages', 'first-image', 'image-error'].includes(kind)) return;
    let data = API.store.get('km_reader_metrics', null);
    if (!data || Date.now() - (Number(data.updatedAt) || 0) > 30 * 24 * 60 * 60 * 1000) data = { counts: {}, totalsMs: {}, maxMs: {} };
    data.counts[kind] = Math.min(1000000, (Number(data.counts[kind]) || 0) + 1);
    if (kind !== 'image-error') {
      const value = Math.max(0, Math.round(Number(durationMs) || 0));
      data.totalsMs[kind] = (Number(data.totalsMs[kind]) || 0) + value;
      data.maxMs[kind] = Math.max(Number(data.maxMs[kind]) || 0, value);
    }
    data.updatedAt = Date.now();
    API.store.set('km_reader_metrics', data);
  }

  const DEFAULTS = { source: 'mangadex', mode: 'vertical', saver: false, accent: 'pink', theme: 'paper', homeMascots: true, homeMotion: true, catalogLayout: 'standard', adult: false, mangadexChapterLang: 'es', showManga: true, showAnime: true, animePlayer: 'exo', animeBlockAds: true, animeLite: false, readerDiagnostics: false, readerBrightness: 100, readerPageWidth: 100, simpleUi: false, reduceMotion: false };
  const S = {
    settings: Object.assign({}, DEFAULTS, API.store.get('km_settings', {})),
    stack: [],
    detail: new Map(),
    chapters: new Map(),
    home: new Map(),
    reader: null,
    readerResizeHandler: null,
    readerCleanup: null,
    returnRoute: new Map(),
    readerReturn: new Map(),
    routeScroll: new Map(),
    catalogStates: new Map(),
    searchAll: false,
    searchSnapshot: null,
    restoreSearchScroll: null,
    health: {},
    downloadQueue: [],
    downloadQueueBusy: false,
    downloadQueueSequence: 0
  };
  S.settings.readerBrightness = Math.max(70, Math.min(130, Number(S.settings.readerBrightness) || 100));
  S.settings.readerPageWidth = Math.max(80, Math.min(100, Number(S.settings.readerPageWidth) || 100));
  function applyReaderPreferences() {
    document.documentElement.style.setProperty('--reader-brightness', String(S.settings.readerBrightness / 100));
    document.documentElement.style.setProperty('--reader-page-width', S.settings.readerPageWidth + '%');
  }
  applyReaderPreferences();
  if (typeof API.setAdultAccessGuard === 'function') API.setAdultAccessGuard(() => S.settings.adult === true);
  const saveSettings = () => {
    API.store.set('km_settings', S.settings);
    if (window.AnimeHTTP && typeof window.AnimeHTTP.setAdultAccessEnabled === 'function') window.AnimeHTTP.setAdultAccessEnabled(S.settings.adult === true);
  };
  const ownMeta = () => API.store.get('km_manga_meta', {});
  const LIB_SCHEMA = 1;
  function exportLibrary() {
    const allow=['source','mode','saver','accent','adult','mangadexChapterLang','showManga','showAnime','animePlayer','animeBlockAds','animeLite','readerGestures','readerDiagnostics','readerBrightness','readerPageWidth','simpleUi','reduceMotion','theme','homeMascots','homeMotion','catalogLayout'], preferences={};
    allow.forEach(k=>{if(Object.prototype.hasOwnProperty.call(S.settings,k))preferences[k]=S.settings[k];});
    return JSON.stringify({format:'kawaiimanga-library',version:LIB_SCHEMA,exportedAt:new Date().toISOString(),library:API.store.get('km_library',[]),progress:API.store.get('km_progress',{}),read:API.store.get('km_read',{}),mangaMeta:ownMeta(),history:{recent:API.store.get('km_recent',[]),savedSearches:API.store.get('km_saved_searches',[])},preferences},null,2);
  }
  function importablePreferences(p) {
    const out = {};
    if (p && typeof p.source === 'string' && API.byId(p.source)) out.source = p.source;
    if (p && ['vertical', 'paged'].includes(p.mode)) out.mode = p.mode;
    if (p && typeof p.readerDiagnostics === 'boolean') out.readerDiagnostics = p.readerDiagnostics;
    if (p && Number.isFinite(Number(p.readerBrightness))) out.readerBrightness = Math.max(70, Math.min(130, Number(p.readerBrightness)));
    if (p && Number.isFinite(Number(p.readerPageWidth))) out.readerPageWidth = Math.max(80, Math.min(100, Number(p.readerPageWidth)));
    if (p && typeof p.saver === 'boolean') out.saver = p.saver;
    if (p && ['pink', 'violet', 'cyan', 'sunset', 'peach', 'mint'].includes(p.accent)) out.accent = p.accent;
    if (p && ['paper', 'night', 'plum'].includes(p.theme)) out.theme = p.theme;
    if (p && ['standard', 'wide'].includes(p.catalogLayout)) out.catalogLayout = p.catalogLayout;
    if (p && typeof p.homeMascots === 'boolean') out.homeMascots = p.homeMascots;
    if (p && typeof p.homeMotion === 'boolean') out.homeMotion = p.homeMotion;
    if (p && typeof p.mangadexChapterLang === 'string' && /^[a-z]{2}(-[A-Za-z0-9]+)?$/.test(p.mangadexChapterLang)) out.mangadexChapterLang = p.mangadexChapterLang;
    ['showManga', 'showAnime', 'animeBlockAds', 'animeLite', 'readerGestures', 'simpleUi', 'reduceMotion'].forEach(k => { if (p && typeof p[k] === 'boolean') out[k] = p[k]; });
    if (p && ['exo', 'webview'].includes(p.animePlayer)) out.animePlayer = p.animePlayer;
    return out;
  }
  function validateLibrary(d) { const obj=x=>x&&typeof x==='object'&&!Array.isArray(x); if(!obj(d)||d.format!=='kawaiimanga-library'||d.version!==LIB_SCHEMA||!Array.isArray(d.library)||!obj(d.progress)||!obj(d.read)||!obj(d.mangaMeta)||!obj(d.history)||!Array.isArray(d.history.recent)||!Array.isArray(d.history.savedSearches)||!obj(d.preferences))throw Error('Formato, versión o esquema JSON no válido.'); if(d.library.length>5000||Object.keys(d.progress).length>10000||Object.keys(d.mangaMeta).length>10000)throw Error('Archivo supera límites permitidos.'); d.library.forEach(x=>{if(!obj(x)||typeof x.src!=='string'||typeof x.id!=='string'||x.src.length>100||x.id.length>500)throw Error('Elemento no válido.');}); return d; }
  function mergeLibrary(d, includePreferences) { validateLibrary(d); const list=API.store.get('km_library',[]),known=new Set(list.map(x=>x.src+':'+x.id)); d.library.forEach(x=>{if(!known.has(x.src+':'+x.id)){known.add(x.src+':'+x.id);list.push(x);}}); API.store.set('km_library',list); [['km_progress',d.progress],['km_read',d.read],['km_manga_meta',d.mangaMeta]].forEach(([k,v])=>{const cur=API.store.get(k,{});Object.keys(v).forEach(x=>{if(!Object.prototype.hasOwnProperty.call(cur,x))cur[x]=v[x];});API.store.set(k,cur);}); [['km_recent',d.history.recent,10],['km_saved_searches',d.history.savedSearches,30]].forEach(([k,v,n])=>{const a=API.store.get(k,[]);v.forEach(x=>{if(typeof x==='string'&&!a.includes(x))a.push(x);});API.store.set(k,a.slice(0,n));}); if(includePreferences) Object.assign(S.settings, importablePreferences(d.preferences)); saveSettings(); }
  function saveDownload(name,text,type) { const u=URL.createObjectURL(new Blob([text],{type:type||'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000); }
  function diagnostic() { let keyStore=false;try{keyStore=!!(window.NativeHTTP&&typeof window.NativeHTTP.secureAvailable==='function'&&window.NativeHTTP.secureAvailable()===true);}catch(_){} const health=Object.keys(S.health).map(id=>({provider:id,status:S.health[id].status,checkedAt:new Date(S.health[id].checkedAt).toISOString()})); return JSON.stringify({format:'kawaiimanga-diagnostic',generatedAt:new Date().toISOString(),network:{online:navigator.onLine===true},version:$('#appVersion')?.textContent||'no disponible',readerMetrics:{enabled:S.settings.readerDiagnostics===true,aggregate:S.settings.readerDiagnostics===true?API.store.get('km_reader_metrics',{}):null},providers:API.SOURCES.map(p=>({provider:String(p.id),adult:!!p.adult,capabilities:{reader:!!(p.capabilities?p.capabilities.reader!==false&&!p.capabilities.metaOnly:!p.metaOnly),browse:typeof p.browse==='function',search:typeof p.search==='function',genres:typeof p.genres==='function',pages:typeof p.pages==='function'}})),providerHealth:health,native:{http:!!window.NativeHTTP,keyStoreAesGcmConfirmed:keyStore}},null,2); }


  function applyCategoryTabs() {
    const mangaTabs = ['home', 'catalog', 'genres', 'library', 'downloads'];
    $$('.tab').forEach((tab) => {
      const id = tab.dataset.tab;
      const hidden = (mangaTabs.indexOf(id) >= 0 && S.settings.showManga === false)
        || (id === 'anime' && S.settings.showAnime === false);
      tab.classList.toggle('hidden', hidden);
    });
    const libraryButton = $('#btnLibrary');
    if (libraryButton) libraryButton.classList.toggle('hidden', S.settings.showManga === false);
    document.body.classList.toggle('anime-lite', !!S.settings.animeLite);
    document.body.classList.toggle('simple-ui', S.settings.simpleUi === true);
    document.body.classList.toggle('reduce-motion', S.settings.reduceMotion === true);
    document.body.classList.toggle('home-motion-off', S.settings.homeMotion === false || S.settings.reduceMotion === true);
    document.documentElement.dataset.theme = ['paper', 'night', 'plum'].includes(S.settings.theme) ? S.settings.theme : 'paper';
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = S.settings.theme === 'paper' ? '#f2eee8' : (S.settings.theme === 'plum' ? '#211d23' : '#121416');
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
    const currentHash = location.hash || '#/home';
    const current = parseHash();
    if (targetParts[0] === 'manga' && targetParts.length >= 3 && current.parts[0] !== 'read') {
      const id = decodeURIComponent(targetParts.slice(2).join('/'));
      S.returnRoute.set(targetParts[1] + ':' + id, currentHash);
      S.routeScroll.set(currentHash, Math.max(0, window.scrollY || 0));
      if (current.parts[0] === 'search' && S.searchSnapshot) S.searchSnapshot.scrollY = window.scrollY;
    }
    if (targetParts[0] === 'read' && targetParts.length >= 3) {
      const source = targetParts[1];
      const mangaId = decodeURIComponent(targetParts[2] || '');
      const currentMangaId = current.parts[0] === 'read' ? decodeURIComponent(current.parts[2] || '') : '';
      if (current.parts[0] !== 'read' || current.parts[1] !== source || currentMangaId !== mangaId) {
        S.readerReturn.set(source + ':' + mangaId, currentHash);
        S.routeScroll.set(currentHash, Math.max(0, window.scrollY || 0));
      }
    }
    if (replace) location.replace('#' + target);
    else location.hash = target;
  }

  function readerReturnTarget(src, mangaId) {
    const key = src + ':' + mangaId;
    const target = S.readerReturn.get(key);
    if (target) { S.readerReturn.delete(key); return target; }
    return src === 'offline' ? '#/downloads' : '#/manga/' + enc(src) + '/' + enc(mangaId);
  }

  function exitReader(src, mangaId) {
    nav(readerReturnTarget(src, mangaId), true);
  }

  function exitDetail(src, mangaId) {
    const key = src + ':' + mangaId;
    const target = S.returnRoute.get(key) || '#/home';
    S.returnRoute.delete(key);
    nav(target, true);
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
    const mangaRoutes = ['home', 'catalog', 'genres', 'search', 'library', 'downloads', 'manga', 'read'];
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
    if (route !== 'read' && S.readerCleanup) { S.readerCleanup(); S.readerCleanup = null; }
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
      else if (route === 'downloads') await viewDownloads();
      else if (route === 'settings') await viewSettings();
      else if (route === 'anime' && window.KawaiiAnimeApp) await window.KawaiiAnimeApp.render(parts.slice(1), params, view, S.settings);
      else if (route === 'manga') await viewDetail(parts[1], decodeURIComponent(parts.slice(2).join('/')));
      else if (route === 'read') await viewReader(parts[1], decodeURIComponent(parts[2] || ''), decodeURIComponent(parts.slice(3).join('/')));
      else await viewHome();
    } catch (e) {
      view.innerHTML = emptyHTML('Algo salió mal', (e && e.message) || 'Error inesperado') +
        '<div style="text-align:center"><button class="chip" onclick="location.reload()">Reintentar</button></div>';
    }
    const hasSearchScroll = route === 'search' && S.restoreSearchScroll != null;
    const restoreY = hasSearchScroll ? S.restoreSearchScroll : S.routeScroll.get(location.hash);
    if (restoreY != null) {
      S.restoreSearchScroll = null;
      S.routeScroll.delete(location.hash);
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
      '<div id="homeCompanions"></div><div id="continueReading"></div><div id="homeCategories"></div><div id="homeBody">' + skeletons(4) + '</div>';
    paintHomeCompanions();
    paintContinueReading();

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

  function paintHomeCompanions() {
    const box = $('#homeCompanions');
    if (!box || S.settings.homeMascots === false) { if (box) box.innerHTML = ''; return; }
    box.innerHTML = '<section class="home-mascots" aria-label="Personajes de KawaiiManga"><div class="mascot-copy"><span class="mascot-eyebrow">UN RINCÓN PARA LEER</span><b>Tu próxima historia<br>te está esperando</b><small>Un momento tranquilo, una página más.</small></div><div class="mascot-stage" aria-hidden="true"><span class="mascot-spark spark-a">✦</span><span class="mascot-spark spark-b">✧</span><img class="mascot megumin" src="img/home-megumin.webp" alt="" loading="lazy" decoding="async"><img class="mascot miku" src="img/home-miku.webp" alt="" loading="lazy" decoding="async"></div></section>' + '<button class="mascot-toggle" type="button" id="hideHomeMascots">Ocultar personajes</button>' ;
    const hide = $('#hideHomeMascots');
    if (hide) hide.onclick = () => { S.settings.homeMascots = false; saveSettings(); paintHomeCompanions(); };
  }

  function paintContinueReading() {
    const box = $('#continueReading');
    if (!box) return;
    const progress = API.store.get('km_progress', {});
    const items = Object.keys(progress).map((key) => progress[key]).filter((x) => x && x.finished !== true && x.src !== 'offline' && x.chapterId && x.mangaId && x.title && (!((API.byId(x.src) || {}).adult) || S.settings.adult)).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)).slice(0, 5);
    if (!items.length) { box.innerHTML = ''; return; }
    box.innerHTML = items.map((item, index) => {
      const pct = item.total ? Math.max(0, Math.min(100, Math.round((Number(item.page) || 1) / Number(item.total) * 100))) : 0;
      return '<section class="continue-card" aria-label="' + (index ? 'Lectura reciente' : 'Continuar lectura') + '"><div class="continue-copy"><span>' + (index ? 'LECTURA RECIENTE' : 'CONTINUAR LEYENDO') + '</span><b>' + esc(item.title) + '</b><small>' + esc(item.label || 'Capítulo') + ' · página ' + esc(item.page || 1) + ' de ' + esc(item.total || '?') + '</small><div class="progress-track"><i style="width:' + pct + '%"></i></div></div><a class="continue-action" href="#/read/' + enc(item.src) + '/' + enc(item.mangaId) + '/' + enc(item.chapterId) + '" aria-label="Continuar ' + esc(item.title) + '">Continuar</a></section>';
    }).join('');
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
    const categoryBox = $('#homeCategories');
    if (categoryBox) categoryBox.innerHTML = homeCategoriesHTML(Object.assign({}, data, { rows }), src);
    let html = '';
    const personalized = localRecommendationRow(data, src);
    if (personalized) html += rowHTML(personalized);
    if (hero.length) html += '<div class="hero">' + hero.map(heroHTML).join('') + '</div>';
    html += rows.map(rowHTML).join('');
    if (!html) html = emptyHTML('Sin contenido', 'Esta fuente no devolvió resultados ahora mismo');
    box.innerHTML = html;
    box.style.animation = 'none';
    void box.offsetHeight;
    box.style.animation = 'viewIn .3s ease both';
  }

  function recordRecentManga(src, id, manga) {
    if (!manga || !manga.title) return;
    const key = src + ':' + id;
    const items = API.store.get('km_recent_manga', []).filter((item) => item && item.src + ':' + item.id !== key);
    items.unshift({ src, id: String(id), title: manga.title, cover: manga.cover || '', genres: (manga.genres || []).map((g) => String((g && g.name) || g || '').trim()).filter(Boolean).slice(0, 16), at: Date.now() });
    API.store.set('km_recent_manga', items.slice(0, 80));
  }

  function localRecommendationRow(data, src) {
    const provider = API.byId(src);
    if (provider.adult && S.settings.adult !== true) return null;
    const recent = API.store.get('km_recent_manga', []).filter((item) => item && item.src === src && (!provider.adult || S.settings.adult === true));
    const library = API.store.get('km_library', []).filter((item) => item && item.src === src);
    const savedKeys = new Set(library.map((item) => src + ':' + item.id));
    const savedSeeds = recent.filter((item) => savedKeys.has(src + ':' + item.id));
    const seeds = savedSeeds.length ? savedSeeds : recent.slice(0, 12);
    const genres = new Set(seeds.flatMap((item) => (item.genres || []).map((genre) => String(genre).toLocaleLowerCase())));
    if (!genres.size) return null;
    const seen = new Set(savedKeys);
    seeds.forEach((item) => seen.add(src + ':' + item.id));
    const candidates = [].concat(data.hero || [], ...(data.rows || []).map((row) => row.items || []))
      .filter((item) => item && item.src === src && !seen.has(src + ':' + item.id))
      .map((item) => ({ item, score: (item.genres || []).reduce((sum, genre) => sum + (genres.has(String((genre && genre.name) || genre).toLocaleLowerCase()) ? 1 : 0), 0) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .filter((entry) => { const key = src + ':' + entry.item.id; if (seen.has(key)) return false; seen.add(key); return true; })
      .slice(0, 12).map((entry) => entry.item);
    if (!candidates.length) return null;
    return { title: savedSeeds.length ? 'Parecidos a tu biblioteca' : 'En sintonía con tus lecturas', items: candidates };
  }

  function homeCategoriesHTML(data, src) {
    const provider = API.byId(src);
    if (!provider || (provider.adult && S.settings.adult !== true)) return '';
    const categories = [];
    const add = (category) => {
      if (!category || !category.title || categories.some((x) => x.title.toLowerCase() === category.title.toLowerCase())) return;
      categories.push(category);
    };
    const progress = API.store.get('km_progress', {});
    const resume = Object.keys(progress).map((key) => progress[key]).filter((x) => x && x.src === src && x.finished !== true && x.chapterId && x.mangaId && x.title).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))[0];
    if (resume) add({ title: 'Continuar leyendo', subtitle: resume.title + ' · ' + (resume.label || 'Capítulo'), href: '#/read/' + enc(resume.src) + '/' + enc(resume.mangaId) + '/' + enc(resume.chapterId), kicker: 'TU LECTURA', cover: resume.cover });

    (data && Array.isArray(data.rows) ? data.rows : []).forEach((row, index) => {
      const items = (row.items || []).filter((item) => item && item.src === src);
      if (!items.length || !row.title) return;
      add({ title: row.title, subtitle: items.length + ' títulos · selección de ' + provider.name, href: '#/catalog?src=' + enc(src) + '&shelf=' + index, kicker: 'DESTACADO POR LA FUENTE', cover: items[0].cover });
    });

    const orders = provider.capabilities && Array.isArray(provider.capabilities.sortOrders) ? provider.capabilities.sortOrders : [];
    const labels = { popular: 'Populares', popularity: 'Populares', latest: 'Recientes', rating: 'Mejor valorados' };
    orders.forEach((order) => {
      const title = labels[order] || order;
      if (categories.some((x) => x.title.toLowerCase().includes(title.toLowerCase()))) return;
      add({ title, subtitle: 'Orden disponible en ' + provider.name, href: '#/catalog?src=' + enc(src) + '&order=' + enc(order), kicker: 'ORDEN COMPATIBLE' });
    });

    const hasGenres = provider.capabilities ? !!(provider.capabilities.genreIndex || provider.capabilities.tagIndex) : typeof provider.genres === 'function';
    if (hasGenres) add({ title: 'Géneros y etiquetas', subtitle: 'Explorar solo las categorías de ' + provider.name, href: '#/genres?src=' + enc(src), kicker: 'EXPLORAR' });
    add({ title: 'Explorar catálogo', subtitle: 'Abrir los resultados navegables de ' + provider.name, href: '#/catalog?src=' + enc(src), kicker: 'VER TODO' });
    if (!categories.length) return '';
    return '<section class="home-categories" aria-label="Categorías de ' + esc(provider.name) + '"><div class="sec-head"><h2><span class="dot"></span>Explora por categoría</h2><span class="category-provider-label">' + esc(provider.name) + '</span></div><div class="category-banners">' + categories.map((category, index) =>
      '<a class="category-banner" href="' + category.href + '" style="--category-delay:' + Math.min(index * 45, 315) + 'ms">' +
      (category.cover ? imgTag(category.cover, 'category-banner-bg', category.title, index < 2) : '<span class="category-banner-art" aria-hidden="true"></span>') +
      '<span class="category-banner-shade"></span><span class="category-banner-copy"><small>' + esc(category.kicker) + '</small><b>' + esc(category.title) + '</b><span>' + esc(category.subtitle) + '</span></span><i class="category-banner-arrow" aria-hidden="true">›</i></a>'
    ).join('') + '</div></section>';
  }

  /* ---------------- catálogo ---------------- */
  async function viewCatalog(params) {
    const src = params.src || S.settings.source;
    if (params.src) { S.settings.source = src; saveSettings(); }
    const routeKey = location.hash || '#/catalog';
    const previousCatalog = S.catalogStates.get(routeKey);
    const savedCatalog = previousCatalog && previousCatalog.src === src ? previousCatalog : null;
    const st = {
      type: (savedCatalog && savedCatalog.type) || params.type || 'todos',
      genre: (savedCatalog && savedCatalog.genre) || params.genre || '',
      order: (savedCatalog && savedCatalog.order) || params.order || 'popular',
      shelfIndex: params.shelf !== undefined && /^\d+$/.test(String(params.shelf)) ? Number(params.shelf) : -1,
      shelfTitle: (savedCatalog && savedCatalog.shelfTitle) || '',
      page: savedCatalog ? Number(savedCatalog.page) || 0 : 0,
      items: savedCatalog && Array.isArray(savedCatalog.items) ? savedCatalog.items.slice() : [],
      hasMore: savedCatalog ? savedCatalog.hasMore === true : true,
      busy: false,
      requestId: 0
    };
    const provider = API.byId(src);
    const caps = provider.capabilities;
    const orders = caps ? (Array.isArray(caps.sortOrders) ? caps.sortOrders : []) : ['popular','latest','rating'];
    if (orders.indexOf('popularity') >= 0 && st.order === 'popular') st.order = 'popularity';
    const types = caps ? (Array.isArray(caps.types) ? caps.types : []) : ['todos','manga','manhwa','manhua'];
    if (provider.adult) { types.length = 0; }

    view.innerHTML = '<section class="catalog-masthead"><div class="catalog-masthead-copy"><span class="catalog-eyebrow"><i></i>DESCUBRE A TU RITMO</span><h1 class="page-title" id="catTitle">' + (st.shelfIndex >= 0 ? esc(st.shelfTitle || 'Selección') : 'Catálogo') + '</h1><p class="page-sub">Historias nuevas para tu próxima lectura</p></div><span class="catalog-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4.5h5.5A2.5 2.5 0 0113 7v13a2.5 2.5 0 00-2.5-2.5H5zM19 4.5h-3.5A2.5 2.5 0 0013 7v13a2.5 2.5 0 012.5-2.5H19z"/></svg></span></section>' +
      '<p class="catalog-context" id="catSub">' + esc(provider.name) + ' · ' + esc(provider.tag) + (st.shelfIndex >= 0 ? ' · <a href="#/catalog?src=' + enc(src) + '">Explorar todo el catálogo</a>' : '') + '</p>' +
      sourcesBar(src) + homeCategoriesHTML(S.home.get(src), src) +
      (st.shelfIndex < 0 && types.length ? '<div class="catalog-filter-label">Tipo de historia</div><div class="chips" id="typeChips" role="group" aria-label="Filtrar por tipo">' +
      types.map((t) => '<button class="chip' + (t === st.type ? ' active' : '') + '" data-type="' + t + '" aria-pressed="' + (t === st.type) + '">' +
        (t === 'todos' ? 'Todos' : t.charAt(0).toUpperCase() + t.slice(1)) + '</button>').join('') + '</div>' : '') +
      (st.shelfIndex < 0 && (orders.length || (provider.capabilities ? !!(provider.capabilities.genreIndex || provider.capabilities.tagIndex) : typeof provider.genres === 'function')) ? '<div class="catalog-filter-label">Orden y filtros</div><div class="chips" id="orderChips" role="group" aria-label="Ordenar o filtrar resultados">' +
      orders.map((k) => [k, ({ popular:'Populares', popularity:'Populares', latest:'Recientes', rating:'Mejor valorados' })[k] || k]).map(([k, l]) =>
        '<button class="chip' + (k === st.order ? ' active' : '') + '" data-order="' + k + '" aria-pressed="' + (k === st.order) + '">' + l + '</button>').join('') +
      (provider.capabilities ? ((provider.capabilities.genreIndex || provider.capabilities.tagIndex) ? '<button class="chip ghost" data-genre-pick="1">Géneros +</button>' : '') : (typeof provider.genres === 'function' ? '<button class="chip ghost" data-genre-pick="1">Géneros +</button>' : '')) +
      '</div>' : '') +
      '<div class="catalog-result-line"><span class="catalog-result-count" id="catStatus" role="status" aria-live="polite">Preparando títulos de ' + esc(provider.name) + '…</span><div class="catalog-layout" role="group" aria-label="Tamaño de portadas"><button type="button" data-cat-layout="standard" aria-pressed="' + (S.settings.catalogLayout !== 'wide') + '" aria-label="Tres columnas, portadas compactas"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="5" height="7" rx="1"/><rect x="9.5" y="4" width="5" height="7" rx="1"/><rect x="16" y="4" width="5" height="7" rx="1"/><rect x="3" y="13" width="5" height="7" rx="1"/><rect x="9.5" y="13" width="5" height="7" rx="1"/><rect x="16" y="13" width="5" height="7" rx="1"/></svg><span>Compactas</span></button><button type="button" data-cat-layout="wide" aria-pressed="' + (S.settings.catalogLayout === 'wide') + '" aria-label="Dos columnas, portadas grandes"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="8" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/></svg><span>Amplias</span></button></div></div>' +
      '<div id="catGrid" class="catalog-grid-wrap' + (S.settings.catalogLayout === 'wide' ? ' density-wide' : '') + '">' + gridSkeletons(9) + '</div>' +
      '<div id="catMore" style="text-align:center;padding:18px 0 6px"></div>';

    const grid = $('#catGrid');
    const more = $('#catMore');

    $$('[data-cat-layout]').forEach((button) => button.onclick = () => {
      S.settings.catalogLayout = button.dataset.catLayout === 'wide' ? 'wide' : 'standard';
      saveSettings();
      grid.classList.toggle('density-wide', S.settings.catalogLayout === 'wide');
      $$('[data-cat-layout]').forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.catLayout === S.settings.catalogLayout)));
    });

    function rememberCatalogState() {
      S.catalogStates.set(routeKey, { src, type: st.type, genre: st.genre, order: st.order, shelfIndex: st.shelfIndex, shelfTitle: st.shelfTitle, page: st.page, items: st.items.slice(), hasMore: st.hasMore });
    }

    async function load(reset) {
      if (st.busy && !reset) return;
      const requestId = ++st.requestId;
      st.busy = true;
      if (reset) { st.page = 0; st.items = []; st.hasMore = true; grid.innerHTML = gridSkeletons(9); more.innerHTML = ''; const status = $('#catStatus'); if (status) status.textContent = 'Buscando en ' + provider.name + '…'; }
      else {
        const button = $('#loadMore');
        if (button) { button.disabled = true; button.innerHTML = '<span class="spin"></span> Cargando…'; }
      }
      try {
        let res;
        if (st.shelfIndex >= 0) {
          let home = S.home.get(src);
          if (!home) { home = await provider.home(); S.home.set(src, home); }
          const row = home && Array.isArray(home.rows) ? home.rows[st.shelfIndex] : null;
          if (!row) throw new Error('Esta selección ya no está disponible en la portada de la fuente.');
          st.shelfTitle = row.title || 'Categoría destacada';
          const title = $('#catTitle');
          const sub = $('#catSub');
          if (title) title.textContent = st.shelfTitle;
          if (sub) sub.textContent = provider.name + ' · ' + (row.items || []).length + ' títulos de la selección del proveedor';
          res = { items: (row.items || []).filter((item) => item && item.src === src), hasMore: false };
        } else {
          res = await provider.browse(Object.assign({ page: st.page }, types.length ? { type: st.type } : {}, orders.length ? { order: st.order } : {}, st.genre ? { genre: st.genre } : {}));
        }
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
        } else { grid.innerHTML = errHTML('No se pudo cargar el catálogo. ' + (e.message || ''), true); const status = $('#catStatus'); if (status) status.textContent = 'No se pudo cargar la selección'; }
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
        const status = $('#catStatus'); if (status) status.textContent = 'Sin títulos para estos filtros';
        rememberCatalogState();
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
      const status = $('#catStatus'); if (status) status.textContent = st.items.length + (st.hasMore ? '+ títulos cargados' : ' títulos') + ' · ' + provider.name;
      more.innerHTML = st.hasMore ? '<button class="chip" id="loadMore">Cargar más</button>' : '<span style="font-size:11px;color:var(--muted)">Fin de los resultados</span>';
      const b = $('#loadMore');
      if (b) b.onclick = loadNextPage;
      rememberCatalogState();
    }

    if ($('#typeChips')) $('#typeChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]');
      if (!b) return;
      st.type = b.dataset.type;
      $$('#typeChips .chip').forEach((c) => { c.classList.toggle('active', c === b); c.setAttribute('aria-pressed', String(c === b)); });
      load(true);
    });
    if ($('#orderChips')) $('#orderChips').addEventListener('click', (e) => {
      const g = e.target.closest('[data-genre-pick]');
      if (g) { openGenreSheet(src, (genre) => { st.genre = genre; load(true); }); return; }
      const b = e.target.closest('[data-order]');
      if (!b) return;
      st.order = b.dataset.order;
      $$('#orderChips .chip[data-order]').forEach((c) => { c.classList.toggle('active', c === b); c.setAttribute('aria-pressed', String(c === b)); });
      load(true);
    });
    grid.addEventListener('click', (e) => {
      if (e.target.closest('[data-retry]')) load(true);
    });

    if (st.items.length) paint(false);
    else await load(true);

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
        '<h3>¿Qué quieres leer hoy?</h3><p>Busca en tus fuentes habituales.</p></div>' + (API.store.get('km_saved_searches',[]).length ? '<div class="sec-head"><h2><span class="dot"></span>Búsquedas guardadas · toca para eliminar</h2></div><div class="chips" id="savedQueries">' + API.store.get('km_saved_searches',[]).map((q,i)=>'<button class="chip" data-saved-query="'+i+'">'+esc(q)+' ×</button>').join('') + '</div>' : '');
      const savedQueries=$('#savedQueries'); if(savedQueries)savedQueries.onclick=(e)=>{const b=e.target.closest('[data-saved-query]');if(!b)return;const a=API.store.get('km_saved_searches',[]);a.splice(Number(b.dataset.savedQuery),1);API.store.set('km_saved_searches',a);render();};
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
      if (!searchItems.length) { body.innerHTML = failedSources.length ? errHTML('Fallaron las fuentes consultadas; no equivale a cero resultados.', true) : emptyHTML('Nada por aquí', 'No se encontraron resultados.'); return; }
      const errors = failedSources.length ? '<p class="search-partial">Algunas fuentes no respondieron: ' + esc(failedSources.join(', ')) + '.</p>' : '';
      body.innerHTML = '<p class="page-sub" style="margin:2px 0 8px">' + searchItems.length + ' resultados' + (S.searchAll ? ' en todas las fuentes' : '') + '</p>' + errors +
        '<div class="grid" id="searchResults">' + searchItems.map(cardHTML).join('') + '</div><button class="chip" id="saveSearch">Guardar búsqueda</button>' +
        (searchHasMore ? '<div class="search-next"><button class="chip" id="searchMore">Siguiente página</button><span>Mostrando ' + searchItems.length + ' resultados</span></div>' : '<p class="search-end">Fin de los resultados</p>');
      const saveButton=$('#saveSearch',body); if(saveButton)saveButton.onclick=()=>{const arr=API.store.get('km_saved_searches',[]),q=input.value.trim()||q0;if(q&&!arr.includes(q)){arr.unshift(q);API.store.set('km_saved_searches',arr.slice(0,30));}toast('Búsqueda guardada');};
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
      if (b) b.onclick = () => exitDetail(src, id);
      return;
    }

    const m = data.manga;
    recordRecentManga(src, id, m);
    const chapters = data.chapters || [];
    const readMap = API.store.get('km_read', {});
    const prog = API.store.get('km_progress', {})[cacheKey];
    const lib = API.store.get('km_library', []);
    const inLib = lib.some((x) => x.src === src && x.id === id);
    const personal = ownMeta()[cacheKey] || {};
    const collections = Array.isArray(personal.collections) ? personal.collections.join(', ') : '';
    const first = chapters[0];
    const canRead = provider.capabilities ? (provider.capabilities.reader !== false && !provider.capabilities.metaOnly) : !provider.metaOnly;
    const lastRead = prog ? chapters.find((c) => c.id === prog.chapterId) : null;
    const nextRead = lastRead || first;
    const typeLabel = m.type || '';

    const detailReturn = S.returnRoute.get(cacheKey) || '';
    view.innerHTML = adultWarningHTML(src) + '<button class="detail-back" id="detailBack"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>Volver a la vista anterior</button>' +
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
      (chapters.length && canRead
        ? '<button class="btn btn-primary" id="readBtn"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 016.5 3H20v18H6.5A2.5 2.5 0 014 18.5z"/><path d="M8 7h8M8 11h6"/></svg>' +
          (prog ? 'Continuar cap. ' + esc(prog.num) : 'Empezar a leer') + '</button>'
        : (canRead ? '<button class="btn btn-primary" id="findBtn"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg>Buscar para leer</button>' : '<span class="page-sub">Esta fuente solo ofrece metadatos.</span>')) +
      '<button class="btn btn-ghost' + (inLib ? ' on' : '') + '" id="libBtn" aria-label="Biblioteca"><svg viewBox="0 0 24 24"><path d="M6 4h12a1 1 0 011 1v15l-7-4-7 4V5a1 1 0 011-1z"/></svg></button>' +
      '</div>' +
      '<section class="personal-manga" aria-label="Tus datos de biblioteca"><h2>Tu biblioteca</h2><label for="personalCollection">Colecciones, separadas por coma</label><input id="personalCollection" maxlength="160" value="' + esc(collections) + '" placeholder="Por leer, favoritos…"><label for="personalNote">Nota personal</label><textarea id="personalNote" maxlength="1000" rows="3">' + esc(personal.note || '') + '</textarea><label for="personalRating">Puntuación (1–5)</label><select id="personalRating"><option value="">Sin puntuación</option>' + [1,2,3,4,5].map(n=>'<option value="'+n+'"'+(Number(personal.rating)===n?' selected':'')+'>'+n+' / 5</option>').join('') + '</select><button type="button" class="chip" id="savePersonalMeta">Guardar datos personales</button></section>' +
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
      (m.chapterListWarning ? '<p class="page-sub md-feed-warning" role="status" aria-live="polite">' + esc(m.chapterListWarning) + '</p>' : '') +
      '<div class="ch-list" id="chList">' +
      (chapters.length
        ? chapters.slice(-12).reverse().map((c) => chRowHTML(c, readMap[src + ':' + c.id], OFFLINE_SUPPORTED.has(src))).join('')
        : '<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px">' +
          (provider.metaOnly ? (src === 'mangaupdates' ? 'MangaUpdates ofrece metadatos y enlaces de referencia, no páginas de lectura. Usa «Buscar para leer» para encontrar capítulos en otra fuente.' : 'Esta fuente solo ofrece metadatos. Usa «Buscar para leer» para encontrar capítulos en otra fuente.') : 'No hay capítulos disponibles en esta fuente.') + '</div>') +
      '</div>';

    // eventos
    const detailBack = $('#detailBack');
    if (detailBack) detailBack.onclick = () => exitDetail(src, id);
    $$('.title-alternates [data-alt-title]').forEach((button) => button.onclick = () => nav('#/search?q=' + enc(button.dataset.altTitle)));
    const syn = $('#syn'), more = $('#moreBtn');
    if (more) more.onclick = () => {
      syn.classList.toggle('clamped');
      more.textContent = syn.classList.contains('clamped') ? 'Leer más' : 'Leer menos';
    };

    const saveMeta = $('#savePersonalMeta');
    if(saveMeta)saveMeta.onclick=()=>{const all=ownMeta();all[cacheKey]={collections:$('#personalCollection').value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,12),note:$('#personalNote').value.trim(),rating:Number($('#personalRating').value)||null,updatedAt:Date.now()};API.store.set('km_manga_meta',all);toast('Datos personales guardados');};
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
    if (allCh) allCh.onclick = (e) => { e.preventDefault(); openChapterSheet(chapters, src, id, readMap, m.title, m.cover); };
    const mdChapterLang = $('#mdChapterLang');
    if (mdChapterLang) mdChapterLang.onchange = () => {
      S.settings.mangadexChapterLang = mdChapterLang.value;
      saveSettings();
      S.chapters.delete(cacheKey);
      viewDetail(src, id);
    };

    $('#chList').addEventListener('click', (e) => {
      const queueButton = e.target.closest('[data-queue-ch]');
      if (queueButton) {
        e.preventDefault(); e.stopPropagation();
        const chapter = chapters.find((item) => String(item.id) === queueButton.dataset.queueCh);
        if (chapter) queueOfflineChapter(src, id, chapter, m.title, m.cover);
        return;
      }
      const row = e.target.closest('[data-ch]');
      if (!row) return;
      nav('#/read/' + src + '/' + enc(id) + '/' + enc(row.dataset.ch));
    });
  }

  function chRowHTML(c, isRead, queueable) {
    return '<div class="ch-item' + (isRead ? ' read' : '') + '" data-ch="' + esc(c.id) + '">' +
      '<div class="ch-num">' + esc(c.num ? c.num : '•') + '</div>' +
      '<div class="ch-info"><b>' + esc(c.label || ('Cap. ' + c.num)) + '</b>' +
      '<span>' + [c.lang ? String(c.lang).toUpperCase() : '', scanGroup(c.group), c.date ? API.fmtDate(c.date) : ''].filter(Boolean).join(' · ') + '</span></div>' +
      (queueable ? '<button type="button" class="chip queue-chapter" data-queue-ch="' + esc(c.id) + '" aria-label="Encolar ' + esc(c.label || ('capítulo ' + c.num)) + '">↓</button>' : '') +
      '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></div>';
  }

  function openChapterSheet(chapters, src, id, readMap, title, cover) {
    const rows = chapters.slice().reverse().map((c) => {
      const read = readMap[src + ':' + c.id];
      return '<div class="sheet-ch-row"><button class="sheet-ch' + (read ? ' active' : '') + '" data-ch="' + esc(c.id) + '">' +
        '<b>' + esc(c.label || ('Cap. ' + c.num)) + '</b><span>' + (read ? 'Leído' : (c.date ? API.fmtDate(c.date) : '')) + '</span></button>' +
        (OFFLINE_SUPPORTED.has(src) ? '<button type="button" class="chip queue-chapter" data-queue-ch="' + esc(c.id) + '" aria-label="Encolar ' + esc(c.label || ('capítulo ' + c.num)) + '">↓</button>' : '') + '</div>';
    }).join('');
    openSheet('Capítulos · ' + chapters.length, rows, (root) => {
      root.addEventListener('click', (e) => {
        const queueButton = e.target.closest('[data-queue-ch]');
        if (queueButton) {
          e.preventDefault(); e.stopPropagation();
          const chapter = chapters.find((item) => String(item.id) === queueButton.dataset.queueCh);
          if (chapter) queueOfflineChapter(src, id, chapter, title, cover);
          return;
        }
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
    if (S.readerCleanup) { S.readerCleanup(); S.readerCleanup = null; }
    const isOffline = src === 'offline';
    const key = src + ':' + mangaId;
    let offlineRecord = null;
    if (isOffline) {
      try {
        const result = await offlineCall('offlineGet', mangaId);
        offlineRecord = result.item || null;
      } catch (error) { view.innerHTML = emptyHTML('Almacén cifrado no disponible', error.message); return; }
      if (!offlineRecord) { view.innerHTML = emptyHTML('Descarga no encontrada', 'El capítulo se eliminó o el almacén cifrado no pudo validarlo.'); return; }
      if ((API.byId(offlineRecord.source) || {}).adult && !S.settings.adult) { view.innerHTML = emptyHTML('Contenido adicional oculto', 'Activa Proveedores adicionales para mostrar esta descarga +18.'); return; }
      const offlineChapter = { src: 'offline', id: mangaId, mangaId, num: 1, label: offlineRecord.label || 'Capítulo guardado', pages: offlineRecord.pages || 0 };
      S.detail.set(key, { manga: { title: offlineRecord.title || 'Lectura offline', cover: offlineRecord.cover || '' } });
      S.chapters.set(key, [offlineChapter]);
    }
    if (S.readerResizeHandler) {
      window.removeEventListener('resize', S.readerResizeHandler);
      S.readerResizeHandler = null;
    }
    const provider = isOffline ? {
      name: 'Copia cifrada de KawaiiManga', capabilities: { reader: true },
      async pages() { return Array.from({ length: Number(offlineRecord.pages) || 0 }, (_, page) => 'https://offline.kawaiimanga.local/' + mangaId + '/' + page); }
    } : API.byId(src);
    const stableReaderPages = src === 'hitomi' || src === 'leermanhwas';
    topbar.classList.add('hidden');
    tabbar.classList.add('hidden');
    document.body.classList.add('reading');
    view.className = 'view no-pad';

    view.innerHTML = '<div class="reader' + (stableReaderPages ? ' reader-stable-pages' : '') + '"><div class="r-progress" id="rprog"></div>' +
      '<div class="r-top" id="rtop"><button class="icon-btn" id="rback" aria-label="Volver a la pantalla anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>' +
      '<div class="t"><b id="rtitle">Cargando…</b><span id="rsub"></span></div>' +
      '<button class="icon-btn" id="rdownload" aria-label="Guardar capítulo cifrado para leer sin conexión"><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5l5 5 5-5"/><path d="M5 17v3h14v-3"/></svg></button><button class="chip hidden" id="rcancel" type="button">Cancelar descarga</button>' +
      '<button class="icon-btn" id="rlist" aria-label="Abrir lista de capítulos"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg></button></div>' +
      '<div class="r-page-ind" id="rind" role="status" aria-live="polite" aria-atomic="true">1 / 1</div>' +
      '<div class="r-scroll" id="rscroll"><div style="padding:60px 20px;text-align:center;color:var(--muted)"><span class="spin"></span> Cargando capítulo…</div></div>' +
      '<div class="r-bar" id="rbar">' +
      '<button class="nav" id="rprev" aria-label="Capítulo anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>' +
      '<div class="mid"><span id="rch">—</span><small id="rmeta"></small></div>' +
      '<button class="nav" id="rnext" aria-label="Capítulo siguiente"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>' +
      '</div></div>';

    const readerRoot = $('.reader');
    const scroll = $('#rscroll');
    const prog = $('#rprog');
    const ind = $('#rind');
    const rtop = $('#rtop');
    const rbar = $('#rbar');
    let activeLoad = 0;
    let pageObserver = null;
    let activePageUrls = [];
    let activeChapter = null;
    let jumpToPageImpl = null;
    scroll.tabIndex = 0;
    const touchSnap = () => { if(S.settings.readerGestures===true && S.settings.mode==='paged'){ const p=Math.round(scroll.scrollLeft/Math.max(1,scroll.clientWidth)); scroll.scrollTo({left:p*scroll.clientWidth,behavior:'smooth'}); } };
    scroll.addEventListener('touchend', touchSnap, {passive:true});

    let chapters = S.chapters.get(key), chapterLoadError = null;
    if (!chapters || !chapters.length) {
      try {
        const d = await provider.detail(mangaId, src === 'mangadex' ? { chapterLang: S.settings.mangadexChapterLang || 'es' } : undefined);
        if (!readerRoot || !readerRoot.isConnected) return;
        S.detail.set(key, d);
        chapters = d.chapters || [];
        S.chapters.set(key, chapters);
      } catch (e) { chapters = []; chapterLoadError = e; }
    }
    if (!chapters.length) {
      if (chapterLoadError) {
        scroll.innerHTML = emptyHTML('No se pudieron cargar los capítulos', (chapterLoadError.message || 'Error temporal del proveedor.')) +
          '<div style="text-align:center"><button class="chip" id="rretrydetail">Reintentar</button></div>';
        const retry = $('#rretrydetail'); if (retry) retry.onclick = () => { S.chapters.delete(key); viewReader(src, mangaId, chapterId); };
      } else scroll.innerHTML = emptyHTML('No hay capítulos', 'Esta fuente no devolvió capítulos para este título.');
      return;
    }
    let index = chapters.findIndex((c) => c.id === chapterId);
    if (index < 0) index = 0;

    const mangaTitle = (S.detail.get(key) && S.detail.get(key).manga.title) || '';

    async function loadChapter(i) {
      if (!readerRoot || !readerRoot.isConnected) return;
      if (S.readerCleanup) { S.readerCleanup(); S.readerCleanup = null; }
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
      activePageUrls = []; activeChapter = ch;
      $('#rtitle').textContent = mangaTitle || 'Leyendo';
      $('#rsub').textContent = ch.label + (scanGroup(ch.group) ? ' · ' + scanGroup(ch.group) : '');
      $('#rch').textContent = ch.label;
      $('#rmeta').textContent = 'Capítulo ' + (index + 1) + ' de ' + chapters.length;
      $('#rprev').disabled = index <= 0;
      $('#rnext').disabled = index >= chapters.length - 1;
      scroll.scrollTop = 0;
      scroll.innerHTML = '<div style="padding:80px 20px;text-align:center;color:var(--muted)"><span class="spin"></span> Cargando páginas…</div>';

      let pages = [];
      const pagesRequestStarted = performance.now();
      try {
        pages = await provider.pages(ch.id, mangaId, { saver: S.settings.saver }, ch);
        if (loadId !== activeLoad || !readerRoot.isConnected) return;
        recordReaderMetric('pages', performance.now() - pagesRequestStarted);
      } catch (e) {
        if (loadId !== activeLoad || !readerRoot.isConnected) return;
        scroll.innerHTML = emptyHTML('No se pudieron cargar las páginas', esc(provider.name || src) + ' · ' + esc(ch.label) + '. ' + (navigator.onLine === false ? 'No hay conexión; revisa la red y vuelve a intentarlo.' : esc(e && e.message ? e.message : 'Problema temporal de la fuente.'))) +
          '<div style="text-align:center"><button class="chip" id="rretry">Reintentar capítulo</button> <button class="chip" id="rfind">Buscar otra fuente</button> <button class="chip" id="ropen">Abrir sitio oficial</button></div>';
        const r = $('#rretry'); if (r) r.onclick = () => loadChapter(index);
        const f = $('#rfind'); if (f) f.onclick = () => openSourceFinder(mangaTitle, src);
        const official = $('#ropen'); if (official) official.onclick = () => { try { if (window.NativeHTTP && window.NativeHTTP.openProvider(src)) return; } catch (_) {} toast('No se pudo abrir el sitio oficial'); };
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
      activePageUrls = pages.slice();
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
      let windowStart = -1, windowEnd = -1, imageFailures = 0, sourceFallbackShown = false, readerUserNavigated = false, firstImageMeasured = false;
      let imageQueue = [], activeImageLoads = 0, lastSavedPage = 0, scrollVelocity = 0, previousScrollOffset = 0, previousScrollTime = 0;
      const retryTimers = [];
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
      jumpToPageImpl = (page) => { const target = Math.max(1, Math.min(total, Number(page) || 1)); if (paged) scroll.scrollLeft = (target - 1) * scroll.clientWidth; else scroll.scrollTop = sumHeights(target - 1); scroll.dispatchEvent(new Event('scroll')); };
      S.readerCleanup = () => {
        imageQueue.length = 0;
        retryTimers.forEach((timer) => clearTimeout(timer));
        virtual.querySelectorAll('img.r-page').forEach((img) => { img.onload = null; img.onerror = null; img.removeAttribute('src'); });
        if (pageObserver) { pageObserver.disconnect(); pageObserver = null; }
      };

      function showPageFailure(img, pageIndex) {
        if (loadId !== activeLoad || !img.isConnected) return;
        img.dataset.loading = '0'; img.classList.remove('loading'); img.classList.add('failed');
        const slot = img.parentElement;
        let box = slot.querySelector('.r-page-error');
        if (!box) { imageFailures++; box = document.createElement('div'); box.className = 'r-page-error'; slot.appendChild(box); }
        recordReaderMetric('image-error', 0);
        const cause = isOffline ? 'La copia cifrada está incompleta o dañada.' : (navigator.onLine === false ? 'Parece que no hay conexión.' : 'El proveedor no entregó una imagen válida o la conexión falló.');
        box.innerHTML = '<p role="status">' + esc(cause) + ' Página ' + (pageIndex + 1) + ' de ' + total + '.</p><button type="button" data-retry-page>Reintentar página</button> <button type="button" data-skip-page>Continuar sin esta página</button>';
        box.querySelector('[data-retry-page]').onclick = () => { img.dataset.loading = '0'; img.dataset.loaded = '0'; img.removeAttribute('src'); img.classList.remove('failed'); startPageLoad(img, pageIndex, true); };
        box.querySelector('[data-skip-page]').onclick = () => { box.innerHTML = '<p role="status">Página ' + (pageIndex + 1) + ' omitida. Puedes continuar y volver a intentarlo más tarde.</p>'; };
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
        const current = pageForScroll();
        imageQueue.sort((a, b) => Math.abs(a.pageIndex - current) - Math.abs(b.pageIndex - current));
        while (activeImageLoads < 3 && imageQueue.length) {
          const item = imageQueue.shift();
          if (!item.img.isConnected || item.img.dataset.loading !== 'queued') continue;
          activeImageLoads++; item.img.dataset.loading = '1'; item.img.dataset.retryCount = '0';
          const begin = () => {
            const img = item.img, pageIndex = item.pageIndex;
            if (loadId !== activeLoad || !img.isConnected) { activeImageLoads--; pumpImageLoads(); return; }
            img.onload = () => {
              if (loadId !== activeLoad) return;
              if (!firstImageMeasured) { firstImageMeasured = true; recordReaderMetric('first-image', performance.now() - pagesRequestStarted); }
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
                retryTimers.push(setTimeout(() => { if (loadId === activeLoad && img.isConnected) { img.removeAttribute('src'); img.src = imgSrc(img.dataset.src); } else { activeImageLoads--; pumpImageLoads(); } }, 300 * (attempts + 1)));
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
        img.setAttribute('fetchpriority', pageIndex === pageForScroll() ? 'high' : 'auto');
        slot.appendChild(img);
        if (paged) img.style.height = Math.max(120, scroll.clientHeight - 110) + 'px';
        return slot;
      }
      function renderWindow() {
        if (loadId !== activeLoad || !virtual.isConnected) return;
        const current = pageForScroll();
        const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
        const constrained = connection.saveData === true || /^(slow-2g|2g)$/.test(connection.effectiveType || '');
        const fastScroll = Math.abs(scrollVelocity) > 1.1;
        const budget = paged ? 7 : (constrained ? 8 : (fastScroll ? 20 : 12));
        const lead = paged ? 2 : (scrollVelocity < -0.15 ? budget - 2 : 2);
        const start = paged ? Math.max(0, current - lead) : Math.max(0, current - lead);
        const end = Math.min(total, start + budget);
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
        endPanel.setAttribute('aria-hidden', 'true');
        endPanel.innerHTML = '<h3>Fin del capítulo ' + esc(ch.num || '') + '</h3><p>' + esc(ch.label) + '</p>' +
          (index < chapters.length - 1
            ? '<button class="btn btn-primary r-end-next" id="rEndNext"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>Siguiente capítulo</button>'
            : '<p style="color:var(--accent);font-weight:800">Has llegado al último capítulo</p>') +
          '<button class="btn btn-ghost" style="width:100%;max-width:320px;margin-top:6px" id="rEndBack">Volver a donde estabas</button>';
        fragment.appendChild(endPanel); virtual.replaceChildren(fragment);
        if (paged) scroll.scrollLeft = horizontalAnchor;
        virtual.querySelectorAll('.r-page').forEach((img) => startPageLoad(img, Number(img.parentElement.dataset.index), false));
        const back = $('#rEndBack'); if (back) back.onclick = () => exitReader(src, mangaId);
      }
      function updateReaderState() {
        if (loadId !== activeLoad) return;
        const current = pageForScroll();
        const page = current + 1;
        const finalPanel = virtual.querySelector('.r-end');
        if (finalPanel) { const atEnd = page === total; finalPanel.classList.toggle('show', atEnd); finalPanel.setAttribute('aria-hidden', atEnd ? 'false' : 'true'); }
        const percent = total > 1 ? Math.round((current / (total - 1)) * 100) : 100;
        prog.style.width = percent + '%'; ind.textContent = page + ' / ' + total;
        const hideChrome = paged ? scroll.scrollLeft > 20 : scroll.scrollTop > 40;
        rtop.classList.toggle('hide', hideChrome); rbar.classList.toggle('hide', hideChrome); ind.classList.toggle('hide', hideChrome);
        const next = $('#rEndNext'); if (next) next.classList.toggle('show', page === total);
        if (page !== lastSavedPage) { lastSavedPage = page; saveProgress(ch, index, total, page); }
        if (page === total && readerUserNavigated) {
          const lastImage = virtual.querySelector('.r-slot[data-index="' + current + '"] .r-page');
          if (!lastImage || lastImage.dataset.loaded !== '1') return;
          const progress = API.store.get('km_progress', {}), k = src + ':' + mangaId;
          if (progress[k]) { progress[k].finished = true; API.store.set('km_progress', progress); }
        }
      }
      const onScroll = () => {
        const now = performance.now(), offset = paged ? scroll.scrollLeft : scroll.scrollTop;
        if (previousScrollTime) { const dt = Math.max(1, now - previousScrollTime); scrollVelocity = (offset - previousScrollOffset) / dt; }
        previousScrollTime = now; previousScrollOffset = offset;
        renderWindow(); updateReaderState();
      };
      scroll.onscroll = onScroll;
      scroll.onwheel = () => { readerUserNavigated = true; updateReaderState(); };
      scroll.ontouchmove = () => { readerUserNavigated = true; updateReaderState(); };
      scroll.onkeydown = (event) => {
        if (event.ctrlKey && event.key === 'ArrowRight' && index < chapters.length - 1) { event.preventDefault(); loadChapter(index + 1); return; }
        if (event.ctrlKey && event.key === 'ArrowLeft' && index > 0) { event.preventDefault(); loadChapter(index - 1); return; }
        if (event.key === 'Escape') { event.preventDefault(); window.__back(); return; }
        if (paged && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) { event.preventDefault(); jumpToPageImpl(pageForScroll() + (event.key === 'ArrowRight' ? 2 : 0)); readerUserNavigated = true; return; }
        if (event.key === 'Home') { event.preventDefault(); if (paged) jumpToPageImpl(1); else scroll.scrollTop = 0; }
        if (event.key === 'End') { event.preventDefault(); if (paged) jumpToPageImpl(total); else scroll.scrollTop = scroll.scrollHeight; }
        if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) { readerUserNavigated = true; updateReaderState(); }
      };
      
      scroll.onclick = (event) => {
        if (event.target.closest('#rEndNext')) { if (index < chapters.length - 1) { readerUserNavigated = true; saveProgress(ch, index, total, total); const done=API.store.get('km_progress',{}), doneKey=src+':'+mangaId; if(done[doneKey]){done[doneKey].finished=true;API.store.set('km_progress',done);} loadChapter(index + 1); } return; }
        if (event.target.closest('button,a,input,.r-page-error')) return;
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
      const old=API.store.get('km_progress',{})[key]; const resume=old&&old.chapterId===ch.id?Math.max(1,Math.min(total,Number(old.page)||1)):1;
      saveProgress(ch,index,total,resume); lastSavedPage=resume; renderWindow(); if(paged)scroll.scrollLeft=(resume-1)*scroll.clientWidth;else scroll.scrollTop=sumHeights(resume-1); updateReaderState();
    }

    function saveProgress(ch, idx, total, page) {
      const all = API.store.get('km_progress', {});
      const k = src + ':' + mangaId;
      const prev = all[k] || {};
      all[k] = {
        src, mangaId, title: mangaTitle, cover: (S.detail.get(k) && S.detail.get(k).manga.cover) || prev.cover || '',
        chapterId: ch.id, num: ch.num, label: ch.label, page, total, index: idx,
        finished: prev.finished === true, at: Date.now()
      };
      API.store.set('km_progress', all);
    }

    $('#rback').onclick = () => exitReader(src, mangaId);
    ind.setAttribute('role', 'button'); ind.setAttribute('tabindex', '0'); ind.setAttribute('aria-label', 'Ir a una página');
    const jumpToPage = () => openSheet('Ir a página', '<label for="jumpPage">Página (1–' + (activePageUrls.length || 1) + ')</label><input id="jumpPage" type="number" min="1" max="' + (activePageUrls.length || 1) + '" value="1" inputmode="numeric" style="width:100%;padding:12px;margin:10px 0;border-radius:12px;background:var(--surface);color:var(--text);border:1px solid var(--line)"><button class="btn btn-primary" id="jumpPageGo" style="width:100%">Ir</button>', (root) => { const input = $('#jumpPage', root); input.value = String(Math.min(activePageUrls.length || 1, Math.max(1, Number(ind.textContent.split('/')[0]) || 1))); $('#jumpPageGo', root).onclick = () => { const page = Math.max(1, Math.min(activePageUrls.length || 1, Number(input.value) || 1)); closeSheet(); if (jumpToPageImpl) jumpToPageImpl(page); }; });
    ind.onclick = jumpToPage; ind.onkeydown = (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); jumpToPage(); } };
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
    $('#rdownload').onclick = async (event) => {
      const button = event.currentTarget;
      if (isOffline) { toast('Este capítulo ya está guardado y se lee desde Descargas'); return; }
      if (!OFFLINE_SUPPORTED.has(src)) {
        const notes = {
          ehentai: 'E-Hentai ofrece Archive Download sujeto a cuenta y GP/créditos. No automatizamos esas acciones ni copiamos las páginas como si fueran una descarga oficial.',
          hentaiera: 'HentaiEra muestra Download y su propio sitio indica que requiere una cuenta gratuita. KawaiiManga no inicia sesión ni reutiliza cookies.',
          hentai2read: 'La FAQ actual confirma descargas de algunos episodios bajo el reproductor para miembros; no confirma un ZIP actual de capítulos manga. La antigua ruta descrita por usuarios no se automatiza.',
          imhentai: 'La web anuncia lectura y descarga, pero no se pudo verificar el flujo actual de archivo de una galería. No se inventará una ruta.',
          hentainexus: 'No se verificó un flujo oficial de descarga de capítulo para esta ficha.'
        };
        const note = notes[src] || 'Esta fuente no tiene un flujo offline verificable en la app.';
        openSheet('Descarga oficial del proveedor', '<p style="font-size:12px;line-height:1.6;color:var(--muted)">' + esc(note) + '</p><button class="btn btn-primary" id="openProviderOfficial" style="width:100%">Abrir sitio oficial</button>', (root) => {
          const open = $('#openProviderOfficial', root);
          if (open) open.onclick = () => { try { if (window.NativeHTTP && window.NativeHTTP.openProvider(src)) closeSheet(); else toast('No se pudo abrir el sitio oficial'); } catch (_) { toast('No se pudo abrir el sitio oficial'); } };
        });
        return;
      }
      if (!activeChapter || !activePageUrls.length) { toast('Espera a que el capítulo termine de cargar'); return; }
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = 'Preparando…';
      const cancelButton = $('#rcancel');
      try {
        const current = await offlineCall('offlineList');
        const duplicate = (current.items || []).find((item) => item.source === src && item.mangaId === mangaId && item.chapterId === activeChapter.id);
        if (duplicate) { toast('Este capítulo ya está guardado sin conexión'); return; }
        const info = S.detail.get(key) && S.detail.get(key).manga || {};
        const operation = offlineCall('offlineSave', src, mangaId, activeChapter.id, mangaTitle || info.title || '', info.cover || '', activeChapter.label || '', JSON.stringify(activePageUrls));
        button.dataset.request = operation.requestId;
        if (cancelButton) cancelButton.classList.remove('hidden');
        if (cancelButton) cancelButton.onclick = () => { try { window.NativeHTTP.offlineCancel(operation.requestId); cancelButton.disabled = true; cancelButton.textContent = 'Cancelando…'; } catch (_) { toast('No se pudo cancelar la descarga'); } };
        button.textContent = 'Guardando 0/' + activePageUrls.length;
        await operation;
        toast('Capítulo cifrado y guardado dentro de KawaiiManga');
      } catch (error) { toast(error.message || 'No se pudo guardar el capítulo'); }
      finally {
        button.disabled = false; button.dataset.request = '';
        if (cancelButton) { cancelButton.classList.add('hidden'); cancelButton.disabled = false; cancelButton.textContent = 'Cancelar descarga'; }
        button.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5l5 5 5-5"/><path d="M5 17v3h14v-3"/></svg>';
      }
    };

    await loadChapter(index);
  }

  /* ---------------- copias offline cifradas ---------------- */
  const offlineIsAdult = (source) => !!((API.byId(source) || {}).adult);
  function paintOfflineQueue() {
    const root = $('#offlineQueue');
    if (!root) return;
    const jobs = (S.downloadQueue || []).filter((job) => !offlineIsAdult(job.src) || S.settings.adult);
    if (!jobs.length) { root.innerHTML = ''; return; }
    root.innerHTML = '<section class="offline-queue"><div class="offline-queue-head"><b>Cola de descargas</b><span>' + jobs.filter((job) => ['queued', 'loading', 'saving'].includes(job.status)).length + ' pendientes</span></div>' + jobs.map((job) => {
      const status = job.status === 'queued' ? 'En cola' : job.status === 'loading' ? 'Buscando páginas…' : job.status === 'saving' ? 'Guardando ' + (job.done || 0) + '/' + (job.total || '?') : job.status === 'done' ? 'Guardado cifrado' : job.status === 'cancelled' ? 'Cancelado' : 'No se pudo completar';
      const busy = ['queued', 'loading', 'saving'].includes(job.status);
      const progress = job.total > 0 ? Math.max(0, Math.min(100, Math.round(job.done / job.total * 100))) : 0;
      return '<article class="offline-queue-row"><div class="offline-queue-info"><b>' + esc(job.title) + '</b><span>' + esc(job.label) + ' · ' + esc(srcName(job.src)) + '</span><small role="status">' + esc(status) + (job.status === 'error' ? ' · ' + esc(job.error || 'Revisa la conexión e inténtalo de nuevo.') : '') + '</small>' + (job.status === 'saving' ? '<div class="progress-track"><i style="width:' + progress + '%"></i></div>' : '') + '</div><div class="offline-actions">' + (busy ? '<button class="chip" data-queue-cancel="' + esc(job.id) + '">Cancelar</button>' : '') + (job.status === 'error' ? '<button class="chip" data-queue-retry="' + esc(job.id) + '">Reintentar</button>' : '') + (!busy && job.status !== 'error' ? '<button class="chip" data-queue-remove="' + esc(job.id) + '" aria-label="Quitar de la cola">Quitar</button>' : '') + '</div></article>';
    }).join('') + '</section>';
    root.onclick = (event) => {
      const cancel = event.target.closest('[data-queue-cancel]');
      const retry = event.target.closest('[data-queue-retry]');
      const remove = event.target.closest('[data-queue-remove]');
      const targetId = cancel ? cancel.dataset.queueCancel : retry ? retry.dataset.queueRetry : remove ? remove.dataset.queueRemove : '';
      const job = S.downloadQueue.find((item) => item.id === targetId);
      if (!job) return;
      if (cancel) cancelOfflineQueueJob(job);
      else if (retry) { job.status = 'queued'; job.error = ''; job.done = 0; job.total = 0; pumpOfflineQueue(); paintOfflineQueue(); }
      else if (remove) { S.downloadQueue = S.downloadQueue.filter((item) => item !== job); paintOfflineQueue(); }
    };
  }
  async function queueOfflineChapter(src, mangaId, chapter, title, cover) {
    const provider = API.byId(src);
    if (!provider || !OFFLINE_SUPPORTED.has(src) || typeof provider.pages !== 'function') { toast('Este proveedor no tiene guardado offline verificado'); return; }
    if (provider.adult && !S.settings.adult) { toast('Activa Proveedores adicionales para usar esta fuente'); return; }
    if (!chapter || !chapter.id || !mangaId) return;
    const key = String(src) + '|' + String(mangaId) + '|' + String(chapter.id);
    if (S.downloadQueue.some((job) => job.key === key && job.status !== 'cancelled')) { toast('Ese capítulo ya está en la cola'); return; }
    try {
      const saved = await offlineCall('offlineList');
      if ((saved.items || []).some((item) => item.source === src && String(item.mangaId) === String(mangaId) && String(item.chapterId) === String(chapter.id))) { toast('Ese capítulo ya está guardado'); return; }
    } catch (_) { toast('No se pudo comprobar el almacén cifrado'); return; }
    if (provider.adult && !S.settings.adult) return;
    if (S.downloadQueue.some((job) => job.key === key && job.status !== 'cancelled')) { toast('Ese capítulo ya está en la cola'); return; }
    const safeChapter = { id: String(chapter.id), label: String(chapter.label || ('Capítulo ' + (chapter.num || ''))), num: Number(chapter.num) || 0, date: chapter.date || 0, lang: String(chapter.lang || ''), group: String(chapter.group || ''), alternates: (Array.isArray(chapter.alternates) ? chapter.alternates : []).map((alt) => ({ id: String(alt.id || ''), group: String(alt.group || '') })).filter((alt) => alt.id) };
    if (S.downloadQueue.length >= 50) S.downloadQueue = S.downloadQueue.filter((job) => ['queued', 'loading', 'saving'].includes(job.status) || job.status === 'error').concat(S.downloadQueue.filter((job) => ['done', 'cancelled'].includes(job.status)).slice(-20));
    S.downloadQueue.push({ id: 'q' + (++S.downloadQueueSequence) + '_' + Date.now(), key, src, mangaId: String(mangaId), chapter: safeChapter, title: String(title || 'Sin título'), label: safeChapter.label, cover: String(cover || ''), status: 'queued', done: 0, total: 0, requestId: '', cancelRequested: false });
    paintOfflineQueue();
    toast('Capítulo añadido a la cola');
    pumpOfflineQueue();
  }
  function cancelOfflineQueueJob(job) {
    if (!job) return;
    job.cancelRequested = true;
    if (job.requestId) { try { if (window.NativeHTTP && window.NativeHTTP.offlineCancel) window.NativeHTTP.offlineCancel(job.requestId); } catch (_) {} }
    job.status = 'cancelled';
    paintOfflineQueue();
  }
  function purgeAdultOfflineQueue() {
    S.downloadQueue.slice().forEach((job) => { if (offlineIsAdult(job.src)) { job.cancelRequested = true; if (job.requestId) { try { window.NativeHTTP.offlineCancel(job.requestId); } catch (_) {} } } });
    S.downloadQueue = S.downloadQueue.filter((job) => !offlineIsAdult(job.src));
    paintOfflineQueue();
  }
  async function pumpOfflineQueue() {
    if (S.downloadQueueBusy) return;
    S.downloadQueueBusy = true;
    try {
      while (true) {
        const job = S.downloadQueue.find((item) => item.status === 'queued');
        if (!job) break;
        const provider = API.byId(job.src);
        if (!provider || !OFFLINE_SUPPORTED.has(job.src) || typeof provider.pages !== 'function') { job.status = 'error'; job.error = 'Proveedor no disponible para guardado offline.'; paintOfflineQueue(); continue; }
        if (provider.adult && !S.settings.adult) { S.downloadQueue = S.downloadQueue.filter((item) => item !== job); paintOfflineQueue(); continue; }
        job.status = 'loading'; paintOfflineQueue();
        try {
          if (job.cancelRequested) { job.status = 'cancelled'; continue; }
          if (provider.adult && !S.settings.adult) { S.downloadQueue = S.downloadQueue.filter((item) => item !== job); continue; }
          const urls = await provider.pages(job.chapter.id, job.mangaId, { saver: S.settings.saver }, job.chapter);
          if (job.cancelRequested) { job.status = 'cancelled'; continue; }
          if (provider.adult && !S.settings.adult) { S.downloadQueue = S.downloadQueue.filter((item) => item !== job); continue; }
          if (!Array.isArray(urls) || !urls.length) throw new Error('No se encontraron páginas');
          if (urls.length > 20000 || urls.some((url) => typeof url !== 'string' || !/^https:\/\//i.test(url))) throw new Error('Lista de páginas no válida');
          const saved = await offlineCall('offlineList');
          if ((saved.items || []).some((item) => item.source === job.src && String(item.mangaId) === job.mangaId && String(item.chapterId) === job.chapter.id)) { job.status = 'done'; job.error = ''; continue; }
          if (job.cancelRequested) { job.status = 'cancelled'; continue; }
          if (provider.adult && !S.settings.adult) { S.downloadQueue = S.downloadQueue.filter((item) => item !== job); continue; }
          job.status = 'saving'; job.done = 0; job.total = urls.length;
          const operation = offlineCall('offlineSave', job.src, job.mangaId, job.chapter.id, job.title, job.cover, job.label, JSON.stringify(urls));
          job.requestId = operation.requestId;
          await operation;
          job.status = job.cancelRequested ? 'cancelled' : 'done'; job.error = '';
        } catch (_) {
          if (job.cancelRequested) job.status = 'cancelled';
          else { job.status = 'error'; job.error = 'Falló la carga o el guardado. Comprueba la conexión.'; }
        } finally { job.requestId = ''; paintOfflineQueue(); }
      }
    } finally { S.downloadQueueBusy = false; paintOfflineQueue(); }
  }
  async function viewDownloads() {
    view.innerHTML = '<div class="page-title">Descargas</div><p class="page-sub">Capítulos cifrados dentro del almacenamiento privado de KawaiiManga; no se guardan en Downloads.</p><div id="offlineQueue"></div><div id="offlineResults">' + skeletons(2) + '</div>';
    paintOfflineQueue();
    const output = $('#offlineResults');
    try {
      const result = await offlineCall('offlineList');
      const all = result.items || [];
      const items = all.filter((item) => !((API.byId(item.source) || {}).adult) || S.settings.adult);
      if (!items.length) {
        output.innerHTML = emptyHTML('Aún no hay capítulos guardados', all.length ? 'Las copias +18 están ocultas hasta activar Proveedores adicionales.' : 'Abre un capítulo compatible y pulsa el icono de descarga para guardarlo cifrado.');
        return;
      }
      const bytes = (n) => { const value = Number(n) || 0; return value > 1024 * 1024 ? (value / (1024 * 1024)).toFixed(1) + ' MB' : Math.max(1, Math.round(value / 1024)) + ' KB'; };
      const visibleBytes = items.reduce((sum, item) => sum + (Number(item.storageBytes) || Number(item.bytes) || 0), 0);
      output.innerHTML = '<p class="page-sub" role="status">' + items.length + ' capítulos · ' + bytes(visibleBytes) + ' ocupados en el almacén privado cifrado.</p><div class="offline-list">' + items.map((item) =>
        '<article class="offline-entry" data-offline-id="' + esc(item.id) + '"><div class="offline-cover">' + (item.cover ? imgTag(item.cover, '', item.title, false) : '<span>' + esc((item.title || '?').charAt(0)) + '</span>') + '</div>' +
        '<div class="offline-info"><b>' + esc(item.title || 'Sin título') + '</b><span>' + esc(item.label || 'Capítulo') + '</span><small>' + esc(srcName(item.source)) + ' · ' + esc(item.pages) + ' páginas · ' + esc(bytes(item.storageBytes || item.bytes)) + ' cifrados</small>' +
        (item.integrityStatus === 'incomplete' ? '<small role="status">Copia incompleta: faltan ' + esc(item.missingPages || 0) + ' archivos de página.</small>' : '') +
        '<div class="offline-actions">' + (item.integrityStatus === 'incomplete' ? '' : '<button class="btn btn-primary" data-offline-open="' + esc(item.id) + '">Leer offline</button>') + '<button class="chip" data-offline-delete="' + esc(item.id) + '">Eliminar</button></div></div></article>'
      ).join('') + '</div>';
      output.onclick = async (event) => {
        const open = event.target.closest('[data-offline-open]');
        if (open) { const id = open.dataset.offlineOpen; nav('#/read/offline/' + enc(id) + '/' + enc(id)); return; }
        const remove = event.target.closest('[data-offline-delete]');
        if (remove) {
          if (!window.confirm('¿Eliminar de forma permanente esta copia cifrada de KawaiiManga?')) return;
          try { await offlineCall('offlineDelete', remove.dataset.offlineDelete); toast('Copia eliminada'); viewDownloads(); }
          catch (error) { toast(error.message || 'No se pudo eliminar la copia'); }
        }
      };
    } catch (error) { output.innerHTML = errHTML('No se pudo abrir el almacén cifrado. ' + error.message, true); }
  }

  /* ---------------- biblioteca ---------------- */
  async function viewLibrary() {
    const lib=API.store.get('km_library',[]), progress=API.store.get('km_progress',{}), meta=ownMeta();
    const visible=x=>{const src=API.SOURCES.find(y=>y.id===x.src);return !src||!src.adult||S.settings.adult;}; let mode='saved',collection='';
    view.innerHTML='<div class="page-title">Biblioteca</div><p class="page-sub">Tu colección y tu progreso</p><div class="searchbar"><label class="sr-only" for="libraryQuery">Buscar biblioteca</label><input id="libraryQuery" type="search" placeholder="Buscar títulos, notas o colección…"></div><div class="chips" role="group" aria-label="Sección"><button class="chip active" data-lib-mode="saved">Guardados</button><button class="chip" data-lib-mode="progress">Progreso</button></div><div class="chips" id="collectionFilters" role="group" aria-label="Filtrar colección"></div><div id="libraryResults" aria-live="polite"></div>';
    const input=$('#libraryQuery'),out=$('#libraryResults'),filters=$('#collectionFilters');
    function paint(){const q=input.value.trim().toLocaleLowerCase(),names=Array.from(new Set(Object.keys(meta).flatMap(k=>Array.isArray(meta[k].collections)?meta[k].collections:[]))).sort();filters.innerHTML='<button class="chip'+(!collection?' active':'')+'" data-collection="">Todas las colecciones</button>'+names.map(x=>'<button class="chip'+(collection===x?' active':'')+'" data-collection="'+esc(x)+'">'+esc(x)+'</button>').join('');
      if(mode==='progress'){const a=Object.keys(progress).map(k=>progress[k]).filter(visible).filter(x=>[x.title,x.label].join(' ').toLocaleLowerCase().includes(q)).sort((x,y)=>(y.at||0)-(x.at||0));out.innerHTML=a.length?'<div class="library-list">'+a.map(x=>{const pct=x.total?Math.round(x.page/x.total*100):0;return '<a class="ch-item" href="#/read/'+enc(x.src)+'/'+enc(x.mangaId)+'/'+enc(x.chapterId)+'"><div class="ch-info"><b>'+esc(x.title||'Sin título')+'</b><span>'+esc(x.label||'')+' · '+pct+'%</span><div class="progress-track"><i style="width:'+pct+'%"></i></div></div></a>';}).join('')+'</div>':emptyHTML('Sin progreso coincidente','Prueba otra búsqueda.');}
      else{const a=lib.filter(visible).filter(x=>{const m=meta[x.src+':'+x.id]||{};return(!collection||(m.collections||[]).includes(collection))&&[x.title,(m.collections||[]).join(' '),m.note].join(' ').toLocaleLowerCase().includes(q);});out.innerHTML=a.length?'<div class="grid">'+a.map(cardHTML).join('')+'</div>':emptyHTML('Sin guardados coincidentes','Guarda títulos o cambia el filtro.');}}
    $$('.chip[data-lib-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.libMode;$$('.chip[data-lib-mode]').forEach(x=>x.classList.toggle('active',x===b));paint();});filters.onclick=e=>{const b=e.target.closest('[data-collection]');if(b){collection=b.dataset.collection;paint();}};input.addEventListener('input',paint);paint();
  }

  /* ---------------- ajustes ---------------- */
  async function viewSettings() {
    const s = S.settings;
    const adultSources = API.SOURCES.filter((x) => x.adult);
    const regularSources = API.SOURCES.filter((x) => !x.adult);
    const accents = [['pink', '#d98da7'], ['violet', '#9278b7'], ['cyan', '#5d9b98'], ['sunset', '#c9825f'], ['peach', '#d79573'], ['mint', '#78a995']];
    view.innerHTML = '<div class="page-title">Ajustes</div><p class="page-sub">Personaliza tu experiencia</p>' +
      '<div class="sec-head"><h2><span class="dot"></span>Tu estilo</h2></div><div class="set-group appearance-group"><div class="set-item"><div class="tx"><b>Ambiente de color</b><span>Elige cómo se siente la app</span></div></div><div class="theme-choices"><button class="theme-choice' + (s.theme === 'paper' ? ' active' : '') + '" data-theme-choice="paper"><i class="theme-swatch paper-swatch"></i><span>Lectura clara</span></button><button class="theme-choice' + (s.theme === 'night' ? ' active' : '') + '" data-theme-choice="night"><i class="theme-swatch night-swatch"></i><span>Noche tinta</span></button><button class="theme-choice' + (s.theme === 'plum' ? ' active' : '') + '" data-theme-choice="plum"><i class="theme-swatch plum-swatch"></i><span>Ciruela</span></button></div><div class="set-item"><div class="tx"><b>Megumin y Miku en Inicio</b><span>Compañeras ilustradas; puedes ocultarlas cuando quieras</span></div><button class="switch' + (s.homeMascots !== false ? ' on' : '') + '" id="homeMascotsSw" role="switch" aria-checked="' + (s.homeMascots !== false) + '" aria-label="Mostrar personajes en Inicio"></button></div><div class="set-item"><div class="tx"><b>Movimiento ambiental</b><span>Pequeñas animaciones decorativas, sin afectar la lectura</span></div><button class="switch' + (s.homeMotion !== false && s.reduceMotion !== true ? ' on' : '') + '" id="homeMotionSw" role="switch" aria-checked="' + (s.homeMotion !== false && s.reduceMotion !== true) + '" aria-label="Activar movimiento ambiental"></button></div></div>' +
      '<div class="sec-head"><h2><span class="dot"></span>Catálogo</h2></div><div class="set-group"><div class="set-item"><div class="tx"><b>Tamaño de las portadas</b><span>Elige más títulos a la vista o portadas grandes</span></div></div><div class="catalog-layout setting-catalog-layout" role="group" aria-label="Tamaño de las portadas"><button type="button" data-cat-layout="standard" aria-pressed="' + (s.catalogLayout !== 'wide') + '">3 columnas · compactas</button><button type="button" data-cat-layout="wide" aria-pressed="' + (s.catalogLayout === 'wide') + '">2 columnas · amplias</button></div></div>' +
      '<div class="sec-head"><h2><span class="dot"></span>Fuente por defecto</h2></div>' +
      '<div class="sources" style="margin-bottom:4px">' + regularSources.map((x) =>
        '<button class="src-pill' + (x.id === s.source ? ' active' : '') + '" data-def="' + x.id + '">' +
        '<span class="ico" style="background:' + x.color + '">' + esc(x.name.charAt(0)) + '</span>' + esc(x.name) + '<small>' + esc(x.tag) + '</small></button>').join('') + '</div>' +
      '<div class="set-group">' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></div>' +
      '<div class="tx"><b>Modo de lectura</b><span>' + (s.mode === 'paged' ? 'Página a página' : 'Desplazamiento vertical') + '</span></div>' +
      '<button class="chip" id="modeBtn">Cambiar</button></div>' +
      '<div class="set-item"><div class="tx"><b>Gestos de ajuste de página</b><span>Solo para el modo página a página; desactivado por defecto</span></div><button class="switch' + (s.readerGestures === true ? ' on' : '') + '" id="readerGestureSw" aria-label="Activar gestos del lector"></button></div>' +
      '<div class="set-item"><div class="tx"><b>Interfaz sencilla</b><span>Controles más grandes y menos movimiento visual</span></div><button class="switch' + (s.simpleUi === true ? ' on' : '') + '" id="simpleUiSw" role="switch" aria-checked="' + (s.simpleUi === true) + '" aria-label="Activar interfaz sencilla"></button></div>' +
      '<div class="set-item"><div class="tx"><b>Reducir movimiento</b><span>Desactiva animaciones decorativas; también se respeta el ajuste del sistema</span></div><button class="switch' + (s.reduceMotion === true ? ' on' : '') + '" id="reduceMotionSw" role="switch" aria-checked="' + (s.reduceMotion === true) + '" aria-label="Reducir movimiento"></button></div>' +
      '<div class="set-item reader-range"><label for="readerBrightness"><b>Brillo del lector</b><span id="readerBrightnessValue">' + s.readerBrightness + '%</span></label><input id="readerBrightness" type="range" min="70" max="130" step="5" value="' + s.readerBrightness + '" aria-label="Brillo de las páginas"></div>' +
      '<div class="set-item reader-range"><label for="readerPageWidth"><b>Ancho de página</b><span id="readerPageWidthValue">' + s.readerPageWidth + '%</span></label><input id="readerPageWidth" type="range" min="80" max="100" step="5" value="' + s.readerPageWidth + '" aria-label="Ancho de las páginas en lectura vertical"></div>' +
      '<div class="set-item"><div class="tx"><b>Medición local del lector</b><span>Opcional: tiempos y fallos agregados; no registra títulos, búsquedas ni URLs</span></div><button class="switch' + (s.readerDiagnostics === true ? ' on' : '') + '" id="readerDiagnosticsSw" role="switch" aria-checked="' + (s.readerDiagnostics === true) + '" aria-label="Medir rendimiento del lector"></button></div>' +
      '<div class="set-item"><div class="tx"><b>Datos de medición</b><span>Se guardan solo en este dispositivo</span></div><button class="chip" id="clearReaderMetrics">Borrar</button></div>' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1116 0"/><path d="M12 12l4-3"/></svg></div>' +
      '<div class="tx"><b>Datos ligeros</b><span>Imágenes de menor peso en MangaDex</span></div>' +
      '<button class="switch' + (s.saver ? ' on' : '') + '" id="saverSw"></button></div>' +
      '<div class="set-item"><div class="ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 2"/></svg></div>' +
      '<div class="tx"><b>Color de acento</b><span>Elige el tono de la app</span></div></div>' +
      '<div class="accents" id="accWrap">' + accents.map(([k, c]) =>
        '<button class="acc' + (s.accent === k ? ' active' : '') + '" data-acc="' + k + '" aria-label="Acento ' + ({pink:'Rosa viejo',violet:'Violeta',cyan:'Verde agua',sunset:'Terracota',peach:'Durazno',mint:'Menta'})[k] + '" title="' + ({pink:'Rosa viejo',violet:'Violeta',cyan:'Verde agua',sunset:'Terracota',peach:'Durazno',mint:'Menta'})[k] + '" style="background:' + c + '"></button>').join('') + '</div>' +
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
      '<div class="sec-head"><h2><span class="dot"></span>Estado de fuentes</h2></div><div class="set-group"><div class="set-item"><div class="tx"><b>Probar fuente seleccionada</b><span id="providerHealthStatus" role="status" aria-live="polite">Sin probar en esta sesión</span></div><button class="chip" id="checkProviderHealth">Probar</button></div></div>' +
      '<div class="sec-head"><h2><span class="dot"></span>Biblioteca y privacidad</h2></div><div class="set-group"><div class="set-item"><div class="tx"><b>Exportar biblioteca JSON</b><span>Metadatos propios, progreso, historial y preferencias permitidas</span></div><button class="chip" id="exportLibrary">Exportar</button></div><div class="set-item"><div class="tx"><b>Importar biblioteca JSON</b><span>Validación y combinación, sin borrar datos</span></div><button class="chip" id="importLibrary">Elegir archivo</button><input id="libraryFile" type="file" accept="application/json,.json" hidden></div><div class="set-item"><div class="tx"><b>Diagnóstico manual</b><span>Estado y capacidades sanitizados</span></div><button class="chip" id="diagnosticBtn">Ver</button></div></div>' +
      '<div class="about"><b>KawaiiManga</b> <button type="button" class="version-trigger" id="appVersion">' + esc(window.NativeHTTP && window.NativeHTTP.appVersion ? window.NativeHTTP.appVersion() : '1.0.45') + '</button><br>Fuentes: ' + regularSources.map((x) => esc(x.name)).join(' · ') + ' · Anime (7 proveedores)<br>' +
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

    $('#exportLibrary').onclick=()=>saveDownload('kawaiimanga-biblioteca.json',exportLibrary(),'application/json');
    $('#checkProviderHealth').onclick=async(event)=>{const button=event.currentTarget,output=$('#providerHealthStatus'),provider=API.byId(S.settings.source);if(provider.adult&&S.settings.adult!==true){output.textContent='Fuente adicional oculta; no se envió ninguna solicitud.';toast('Activa Proveedores adicionales para probar esta fuente');return;}button.disabled=true;button.textContent='Probando…';output.textContent='Comprobando disponibilidad…';try{if(typeof provider.ping==='function')await provider.ping();else if(typeof provider.home==='function')await provider.home();else throw new Error('La fuente no ofrece una prueba de conectividad compatible');S.health[provider.id]={status:'available',checkedAt:Date.now()};output.textContent='Respuesta recibida de '+provider.name+'. Esto no garantiza que todas sus funciones estén disponibles.';toast('Prueba de '+provider.name+' completada');}catch(_){S.health[provider.id]={status:'unavailable',checkedAt:Date.now()};output.textContent='No se obtuvo respuesta de '+provider.name+'. Puede ser un problema temporal, de red o del proveedor.';toast('No se pudo comprobar '+provider.name);}finally{button.disabled=false;button.textContent='Probar';}};
    $('#importLibrary').onclick=()=>$('#libraryFile').click();
    $('#libraryFile').onchange=async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;try{if(f.size>5242880)throw Error('Archivo supera 5 MB.');const d=validateLibrary(JSON.parse(await f.text()));openSheet('Confirmar importación','<p>Se combinarán '+d.library.length+' guardados sin borrar ni sobrescribir datos actuales. Puedes conservar tus ajustes o importar los ajustes compatibles. La preferencia +18 no se importa; las credenciales quedan excluidas.</p><button class="btn btn-primary" id="confirmImport">Importar datos y conservar ajustes</button><button class="btn btn-ghost" id="confirmImportPrefs">Importar datos y ajustes compatibles</button><button class="btn btn-ghost" id="cancelImport">Cancelar</button>',root=>{const runImport=includePreferences=>{try{mergeLibrary(d,includePreferences);closeSheet();toast(includePreferences?'Datos y ajustes importados':'Importación combinada');}catch(err){toast(err.message);}};$('#confirmImport',root).onclick=()=>runImport(false);$('#confirmImportPrefs',root).onclick=()=>runImport(true);$('#cancelImport',root).onclick=closeSheet;});}catch(err){toast(err.message||'JSON no válido');}e.target.value='';};
    $('#diagnosticBtn').onclick=()=>{const text=diagnostic();openSheet('Diagnóstico sanitizado','<p>No incluye URLs completas, búsquedas, IDs personales ni credenciales.</p><pre class="diagnostic-output">'+esc(text)+'</pre><button class="chip" id="copyDiagnostic">Copiar / descargar</button>',root=>{$('#copyDiagnostic',root).onclick=async()=>{try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(text);toast('Diagnóstico copiado');return;}}catch(_){}saveDownload('kawaiimanga-diagnostico.json',text);toast('Diagnóstico descargado');};});};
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
    $('#readerGestureSw').onclick=(e)=>{S.settings.readerGestures=S.settings.readerGestures!==true;saveSettings();e.currentTarget.classList.toggle('on',S.settings.readerGestures);};
    $('#readerBrightness').oninput=(e)=>{S.settings.readerBrightness=Number(e.currentTarget.value);$('#readerBrightnessValue').textContent=S.settings.readerBrightness+'%';applyReaderPreferences();saveSettings();};
    $('#readerPageWidth').oninput=(e)=>{S.settings.readerPageWidth=Number(e.currentTarget.value);$('#readerPageWidthValue').textContent=S.settings.readerPageWidth+'%';applyReaderPreferences();saveSettings();};
    $('#readerDiagnosticsSw').onclick=(e)=>{S.settings.readerDiagnostics=S.settings.readerDiagnostics!==true;saveSettings();e.currentTarget.classList.toggle('on',S.settings.readerDiagnostics);e.currentTarget.setAttribute('aria-checked',String(S.settings.readerDiagnostics));toast(S.settings.readerDiagnostics?'Medición local activada':'Medición local desactivada');};
    $('#clearReaderMetrics').onclick=()=>{API.store.del('km_reader_metrics');toast('Métricas locales borradas');};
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
    $$('[data-theme-choice]').forEach((b) => b.onclick = () => { S.settings.theme = b.dataset.themeChoice; saveSettings(); applyCategoryTabs(); $$('[data-theme-choice]').forEach((x) => x.classList.toggle('active', x === b)); toast('Ambiente actualizado'); });
    $$('[data-cat-layout]').forEach((b) => b.onclick = () => { S.settings.catalogLayout = b.dataset.catLayout === 'wide' ? 'wide' : 'standard'; saveSettings(); $$('[data-cat-layout]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.catLayout === S.settings.catalogLayout))); toast(S.settings.catalogLayout === 'wide' ? 'Portadas grandes activadas' : 'Vista compacta activada'); });
    $('#homeMascotsSw').onclick = (e) => { S.settings.homeMascots = S.settings.homeMascots === false; saveSettings(); e.currentTarget.classList.toggle('on', S.settings.homeMascots); e.currentTarget.setAttribute('aria-checked', String(S.settings.homeMascots)); toast(S.settings.homeMascots ? 'Personajes visibles en Inicio' : 'Personajes ocultos'); };
    $('#homeMotionSw').onclick = (e) => { S.settings.homeMotion = S.settings.homeMotion === false; saveSettings(); applyCategoryTabs(); e.currentTarget.classList.toggle('on', S.settings.homeMotion && !S.settings.reduceMotion); e.currentTarget.setAttribute('aria-checked', String(S.settings.homeMotion && !S.settings.reduceMotion)); toast(S.settings.homeMotion ? 'Movimiento ambiental activado' : 'Movimiento ambiental pausado'); };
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
    $('#simpleUiSw').onclick = (e) => { S.settings.simpleUi = S.settings.simpleUi !== true; saveSettings(); applyCategoryTabs(); e.currentTarget.classList.toggle('on', S.settings.simpleUi); e.currentTarget.setAttribute('aria-checked', String(S.settings.simpleUi)); };
    $('#reduceMotionSw').onclick = (e) => { S.settings.reduceMotion = S.settings.reduceMotion !== true; saveSettings(); applyCategoryTabs(); e.currentTarget.classList.toggle('on', S.settings.reduceMotion); e.currentTarget.setAttribute('aria-checked', String(S.settings.reduceMotion)); };
  }

  function applyAccent() {
    const map = {
      pink: ['#d98da7', '#ae92bb', 'linear-gradient(135deg,#d98da7 0%,#ae92bb 100%)'],
      violet: ['#a06bff', '#6b8bff', 'linear-gradient(135deg,#a06bff 0%,#7a6bff 55%,#5a8bff 100%)'],
      cyan: ['#62c8c1', '#6b9bff', 'linear-gradient(135deg,#62c8c1 0%,#6b9bff 55%,#7a6bff 100%)'],
      sunset: ['#c9825f', '#d98da7', 'linear-gradient(135deg,#c9825f 0%,#d98da7 100%)'],
      peach: ['#d79573', '#c9825f', 'linear-gradient(135deg,#d79573 0%,#c9825f 100%)'],
      mint: ['#78a995', '#5d9b98', 'linear-gradient(135deg,#78a995 0%,#5d9b98 100%)']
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
          purgeAdultOfflineQueue();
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
      '<p style="font-size:12px;line-height:1.55;color:var(--muted)">La API exige una credencial propia para mostrar galerías. No incluyas claves de terceros. En Android solo se considera protegida con Android Keystore (AES-GCM) si la integración nativa lo confirma. Si no está disponible o no se confirma, puede quedar en localStorage sin cifrar; no guardes claves que no quieras exponer en el dispositivo.</p>' +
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
        purgeAdultOfflineQueue();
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
    if (document.body && document.body.classList.contains('update-required')) return;
    if ($('#sheetWrap').classList.contains('open')) { closeSheet(); return; }
    const current = parseHash();
    if (current.parts[0] === 'read') {
      const activeSave = Array.from(offlinePending.values()).some((pending) => pending.method === 'offlineSave');
      if (activeSave && !window.confirm('Hay una descarga en curso. ¿Volver al título? El guardado continuará mientras la app siga abierta.')) return;
      exitReader(current.parts[1], decodeURIComponent(current.parts[2] || ''));
      return;
    }
    if (current.parts[0] === 'manga') {
      const src = current.parts[1];
      const id = decodeURIComponent(current.parts.slice(2).join('/'));
      const previous = S.returnRoute.get(src + ':' + id);
      if (previous) { exitDetail(src, id); return; }
      nav('#/home', true);
      return;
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
    applyCategoryTabs();
    if (!location.hash) location.replace('#/home');
    render();
    setTimeout(() => splash.classList.add('hide'), 900);
    setTimeout(() => { if (splash.parentNode) splash.remove(); }, 1600);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
