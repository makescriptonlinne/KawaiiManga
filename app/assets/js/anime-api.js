/* KawaiiManga · cliente independiente para proveedores de Anime */
(function (global) {
  'use strict';

  const PROVIDERS = [
    { id: 'tioanime', name: 'TioAnime', color: '#ff6ba8', base: 'https://tioanime.com', warning: 'En la comprobación pública el sitio mostró un aviso de falta de espacio. Puede fallar temporalmente.' },
    { id: 'animeav', name: 'AnimeAV', color: '#62c8c1', base: 'https://animeav1.com', warning: 'El catálogo y las fichas respondieron en la comprobación; no se verificó la reproducción.' },
    { id: 'jkanime', name: 'MonosChinos', color: '#ff9f6b', base: 'https://vww.monoschinos2.net', warning: 'Se observó paginación HTML por POST y una página pública de episodio; los enlaces de host pueden cambiar.' },
    { id: 'jk2anime', name: 'JK2Anime', color: '#8c7dff', base: 'https://jkanime.net', warning: 'Puede responder 403 o mostrar Cloudflare. No se evita el desafío; el reproductor web usa la página pública del episodio.' },
    { id: 'animeflv', name: 'AnimeFLV', color: '#6b9bff', base: 'https://www4.animeflv.net', warning: 'Portada, catálogo, fichas y un filtro de género fueron observados. Episodios y servidores no están confirmados.' },
    { id: 'animejara', name: 'AnimeJara', color: '#ff6bd6', base: 'https://animejara.com', warning: 'El dominio no resolvió DNS en la última comprobación; sus rutas internas quedan desactivadas hasta verificar disponibilidad.' },
    { id: 'henaojara', name: 'HenaoJara', color: '#a06bff', base: 'https://ww1.henaojara.net', warning: 'La portada y las páginas públicas respondieron; el endpoint /hj no se usa porque su comportamiento no se verificó.' },
    { id: 'animejd', name: 'AnimeJD', color: '#64b5f6', base: 'https://animejd.lat', warning: 'Catálogo y fichas JSON públicos verificados. Los capítulos ofrecen enlaces embed, no vídeo directo; se abrirán en la página externa mediante WebView.' },
    { id: 'animeflvone', name: 'AnimeFLVOne', color: '#80cbc4', base: 'https://vww.animeflv.one', warning: 'Búsqueda, fichas y opciones del endpoint público /flv verificados hasta iframes externos. No se afirma compatibilidad con ExoPlayer; se abrirán con WebView.' },
    { id: 'anizone', name: 'AniZone', color: '#ce93d8', base: 'https://anizone.to', warning: 'Solo navegación por catálogo y página de episodio. Se observó CAPTCHA; la app no lo evita ni extrae medios.' },
    { id: 'lacartoons', name: 'LaCartoons', color: '#ffcc80', base: 'https://www.lacartoons.com', warning: 'Se detectaron rutas públicas de serie y episodio, pero no se verificó reproducción. Se abre la página oficial; no se porta el protector externo.' },
    { id: 'latanime', name: 'Latanime', color: '#f48fb1', base: 'https://latanime.org', warning: 'Catálogo y rutas de episodio observados; el host externo mostró CAPTCHA. La app no automatiza ni elude ese desafío.' },
    { id: 'topanimes', name: 'TopAnimes', color: '#a5d6a7', base: 'https://topanimes.org', warning: 'Se verificaron búsqueda, ficha y ruta de episodio. El protector de reproductor no se ejecuta ni se extrae; se abre la página en WebView.' },
    { id: 'animegratis', name: 'AnimeGratis', color: '#ffab91', base: 'https://animegratis.net', manualPage: true, warning: 'Acceso manual al sitio oficial únicamente. Por sus términos, la app no automatiza catálogo, episodios ni reproducción.' },
    { id: 'tokianime', name: 'TokiAnime', color: '#90caf9', base: 'https://tokianime.tv', manualPage: true, warning: 'Acceso manual al sitio oficial únicamente. No se automatiza scraping ni resolución del player.' },
    { id: 'erome', name: 'Erome', color: '#ff759f', base: 'https://es.erome.com', adult: true, adultGroup: 'video', manualPage: true, warning: 'Video +18. Solo abre el sitio oficial en WebView; la app no recopila ni descarga contenido.' },
    { id: 'pornhub', name: 'Pornhub', color: '#f5a623', base: 'https://www.pornhub.com', adult: true, adultGroup: 'video', manualPage: true, warning: 'Video +18. Solo abre el sitio oficial en WebView; la app no recopila ni descarga contenido.' },
    { id: 'hentaila', name: 'Hentaila.io', color: '#bb83ff', base: 'https://hentaila.io', adult: true, adultGroup: 'anime', warning: 'Anime +18. Catálogo, búsqueda, fichas y categorías usan metadatos públicos; los episodios se abren en el WebView oficial. Se excluyen del índice nativo algunas etiquetas sexualizadas de menores; no se descargan ni extraen videos.' },
    { id: 'rule34', name: 'Rule34', color: '#f48fb1', base: 'https://rule34.xxx', adult: true, adultGroup: 'anime', postCatalog: true, warning: 'Catálogo de publicaciones +18 (imágenes/posts), no episodios de anime. Requiere tus credenciales personales de API; se guardan solo en memoria durante esta sesión. El proveedor prohíbe anuncios y paywalls en clientes que usan su API.' }
  ];
  const PROVIDER_BY_ID = Object.create(null);
  PROVIDERS.forEach((p) => { PROVIDER_BY_ID[p.id] = p; });
  const pending = new Map();
  const cache = new Map();
  let requestNumber = 0;
  let adultAccessEnabled = false;
  let rule34Credentials = null;
  const R34_BLOCKED = /(^|\s)(loli|lolicon|shota|shotacon|underage|minor|child|children|young)(\s|$)/i;
  function rule34TagString(input) {
    let tags = String(input || '').trim().replace(/[^\w\-:\s]/g, ' ').replace(/\s+/g, ' ');
    if (R34_BLOCKED.test(tags)) throw new Error('Se rechazó una etiqueta sexualizada asociada a menores.');
    tags = tags.replace(/(?:^|\s)rating:[\w-]+/gi, '').trim();
    return ['rating:explicit', '-loli', '-lolicon', '-shota', '-shotacon', '-underage', '-minor', '-child', '-children', tags].filter(Boolean).join(' ');
  }
  function rule34Normalize(post) {
    const id = String(post.id || '');
    const tags = String(post.tags || '').split(/\s+/).filter(Boolean);
    return { id, title: 'Publicación #' + id, imageUrl: post.preview_url || post.sample_url || post.file_url || '',
      poster: post.preview_url || post.sample_url || post.file_url || '', synopsis: '', tags,
      score: Number(post.score || 0), rating: post.rating || 'explicit',
      postUrl: 'https://rule34.xxx/index.php?page=post&s=view&id=' + encodeURIComponent(id),
      fileUrl: post.file_url || '', width: Number(post.width || 0), height: Number(post.height || 0) };
  }
  async function rule34Fetch(tags, page) {
    if (!rule34Credentials) throw new Error('Configura tus credenciales personales de Rule34 (user_id y api_key) para consultar el catálogo.');
    const params = new URLSearchParams({ page: 'dapi', s: 'post', q: 'index', json: '1', limit: '100', pid: String(Math.max(0, Number(page) || 0)), tags });
    params.set('user_id', rule34Credentials.userId);
    params.set('api_key', rule34Credentials.apiKey);
    const result = await global.API.net.request('https://api.rule34.xxx/index.php?' + params.toString(), { headers: { Accept: 'application/json' }, ttl: 2 * 60 * 1000 });
    let data;
    try { data = JSON.parse(result.body); } catch (_) { throw new Error('Rule34 devolvió una respuesta no válida. Verifica tus credenciales y conexión.'); }
    if (!Array.isArray(data)) throw new Error((data && data.message) || 'Rule34 no devolvió una lista de publicaciones.');
    return { items: data.filter((p) => p && p.id).map(rule34Normalize), hasMore: data.length === 100 };
  }
  function rule34Query(q) { return rule34TagString(String(q || '').slice(0, 100)); }

  global.__animeNativeResolve = function (id, raw) {
    const task = pending.get(id);
    if (!task) return;
    pending.delete(id);
    let payload;
    try { payload = typeof raw === 'string' ? JSON.parse(raw) : raw; }
    catch (e) { task.reject(new Error('Respuesta Anime inválida')); return; }
    if (!payload || !payload.ok) {
      task.reject(new Error((payload && payload.error) || 'Error al consultar el proveedor'));
      return;
    }
    task.resolve(payload.data);
  };

  function call(provider, action, args, ttl) {
    if (!PROVIDER_BY_ID[provider]) return Promise.reject(new Error('Proveedor Anime desconocido'));
    if (PROVIDER_BY_ID[provider].adult && !adultAccessEnabled) return Promise.reject(new Error('El acceso +18 está desactivado.'));
    if (provider === 'rule34') {
      try {
        if (action === 'latest' || action === 'search' || action === 'genre') return rule34Fetch(action === 'search' ? rule34Query(args && args.q) : rule34Query(args && args.genre), args && args.page);
        if (action === 'info') return rule34Fetch('id:' + String(args && args.id || ''), 0).then((r) => {
          const p = r.items[0]; if (!p) throw new Error('No se encontró esa publicación.');
          return { id: p.id, title: p.title, poster: p.poster, synopsis: 'Etiquetas: ' + p.tags.join(', '), genres: p.tags.slice(0, 50), episodes: [], postUrl: p.postUrl, score: p.score, rating: p.rating, fileUrl: p.fileUrl };
        });
        if (action === 'genres') return Promise.resolve([{ name: 'anime', id: 'anime' }]);
        if (action === 'servers') return Promise.resolve([]);
      } catch (error) { return Promise.reject(error); }
    }
    if (!global.AnimeHTTP || typeof global.AnimeHTTP.call !== 'function') {
      return Promise.reject(new Error('El puente Anime de Android no está disponible'));
    }
    const key = provider + '|' + action + '|' + JSON.stringify(args || {});
    const now = Date.now();
    const hit = cache.get(key);
    if (hit && now - hit.time < ttl) return Promise.resolve(hit.value);
    if (cache.has(key) && now - cache.get(key).time >= ttl) cache.delete(key);
    const existing = pending.get('cache:' + key);
    if (existing) return existing.promise;

    const id = 'anime_' + (++requestNumber);
    let resolveTask, rejectTask;
    const promise = new Promise((resolve, reject) => { resolveTask = resolve; rejectTask = reject; });
    const timeout = setTimeout(() => {
      const task = pending.get(id);
      if (!task) return;
      pending.delete(id);
      pending.delete('cache:' + key);
      rejectTask(new Error('Tiempo de espera agotado al consultar ' + PROVIDER_BY_ID[provider].name));
    }, 28000);
    pending.set(id, {
      promise,
      resolve(value) {
        clearTimeout(timeout);
        pending.delete('cache:' + key);
        cache.set(key, { time: Date.now(), value });
        if (cache.size > 120) cache.delete(cache.keys().next().value);
        resolveTask(value);
      },
      reject(error) {
        clearTimeout(timeout);
        pending.delete('cache:' + key);
        rejectTask(error);
      }
    });
    pending.set('cache:' + key, { promise });
    try {
      global.AnimeHTTP.call(id, provider, action, JSON.stringify(args || {}));
    } catch (e) {
      const task = pending.get(id);
      if (task) task.reject(e);
    }
    return promise;
  }

  async function queryEveryProvider(action, args) {
    return Promise.all(PROVIDERS.filter((provider) => !provider.adult).map(async (provider) => {
      try {
        const items = await call(provider.id, action, args || {}, 90 * 1000);
        return { id: provider.id, name: provider.name, ok: true, items: Array.isArray(items) ? items : [], error: '' };
      } catch (error) {
        return { id: provider.id, name: provider.name, ok: false, items: [], error: error && error.message ? error.message : 'Sin respuesta' };
      }
    }));
  }

  global.AnimeAPI = {
    providers: PROVIDERS.slice(),
    setAdultAccessEnabled(enabled) { adultAccessEnabled = enabled === true; },
    provider(id) { return PROVIDER_BY_ID[id] || PROVIDER_BY_ID.tioanime; },
    latest(id, page) { return call(id, 'latest', { page: Number(page) || 0 }, 90 * 1000); },
    search(id, q, page) { return call(id, 'search', { q: String(q || '').slice(0, 120), page: Number(page) || 0 }, 90 * 1000); },
    latestAll() { return queryEveryProvider('latest', {}); },
    async searchAll(q) {
      const groups = await queryEveryProvider('search', { q: String(q || '').slice(0, 120) });
      const results = [];
      groups.forEach((group) => group.items.forEach((item) => results.push(Object.assign({}, item, { __providerId: group.id }))));
      return { groups, items: results };
    },
    info(id, animeId) { return call(id, 'info', { id: String(animeId || '') }, 5 * 60 * 1000); },
    servers(id, animeId, episode) { return call(id, 'servers', { id: String(animeId || ''), episode: String(episode || '') }, 60 * 1000); },
    genres(id) { return call(id, 'genres', {}, 30 * 60 * 1000); },
    genre(id, genre, page) { return call(id, 'genre', { genre: String(genre || ''), page: Number(page) || 0 }, 2 * 60 * 1000); },
    configureRule34(userId, apiKey) {
      const uid = String(userId || '').trim(); const key = String(apiKey || '').trim();
      if (!/^\d+$/.test(uid) || !/^[A-Za-z0-9_-]{8,160}$/.test(key)) throw new Error('El user_id o api_key no tiene un formato válido.');
      rule34Credentials = { userId: uid, apiKey: key }; cache.clear();
      if (global.API && typeof global.API.clearCache === 'function') global.API.clearCache();
      return true;
    },
    clearRule34Credentials() {
      rule34Credentials = null; cache.clear();
      if (global.API && typeof global.API.clearCache === 'function') global.API.clearCache();
    },
    clearCache() { cache.clear(); }
  };
})(window);
