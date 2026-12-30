/* =========================================================
   KawaiiManga · capa de datos multi-fuente
   Fuentes: MangaDex · ManhwaWeb · MangaPill · AniList
   ========================================================= */
(function (global) {
  'use strict';

  const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
  const MD = 'https://api.mangadex.org';
  const MW = 'https://api.manhwaweb.com';
  const MP = 'https://mangapill.com';
  const AL = 'https://graphql.anilist.co';
  const APP_UA = 'KawaiiManga/1.0 (Android; +https://kawaiimanga.app)';

  /* ---------------- utilidades ---------------- */
  const qs = (obj) => {
    const parts = [];
    Object.keys(obj || {}).forEach((k) => {
      const v = obj[k];
      if (v === undefined || v === null || v === '') return;
      (Array.isArray(v) ? v : [v]).forEach((x) => parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(x)));
    });
    return parts.length ? '?' + parts.join('&') : '';
  };
  const safePage = (value) => {
    const page = Number(value || 0);
    return Number.isSafeInteger(page) && page >= 0 && page <= 100000 ? page : 0;
  };

  const strip = (html) => String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const fmtDate = (d) => {
    if (!d) return '';
    const dt = typeof d === 'number' ? new Date(d) : new Date(d);
    if (isNaN(dt.getTime())) return '';
    const diff = (Date.now() - dt.getTime()) / 1000;
    if (diff < 60) return 'ahora';
    if (diff < 3600) return Math.floor(diff / 60) + ' min';
    if (diff < 86400) return Math.floor(diff / 3600) + ' h';
    if (diff < 604800) return Math.floor(diff / 86400) + ' d';
    return dt.toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const STATUS_ES = {
    ongoing: 'En curso', completed: 'Completo', hiatus: 'En pausa',
    cancelled: 'Cancelado', publishing: 'Publicándose', finished: 'Finalizado',
    publicandose: 'Publicándose', finalizado: 'Finalizado', pausado: 'En pausa',
    RELEASING: 'En curso', FINISHED: 'Completo', HIATUS: 'En pausa', NOT_YET_RELEASED: 'Próximamente', CANCELLED: 'Cancelado'
  };
  const statusEs = (s) => STATUS_ES[s] || (s ? String(s) : '—');

  /* ---------------- almacenamiento ---------------- */
  const store = {
    get(k, d) {
      try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ---------------- HTTP con puente nativo ---------------- */
  const mem = new Map();
  const inflight = new Map();
  const cGet = (k) => { const c = mem.get(k); if (c && Date.now() - c.t < c.ttl) return c.v; return null; };
  const cSet = (k, v, ttl) => { mem.set(k, { t: Date.now(), v, ttl: ttl || 5 * 60000 }); if (mem.size > 220) mem.delete(mem.keys().next().value); };

  let rid = 0;
  const pending = new Map();
  global.__netResolve = function (id, payload) {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    try { p.resolve(typeof payload === 'string' ? JSON.parse(payload) : payload); }
    catch (e) { p.reject(new Error('respuesta inválida')); }
  };

  function nativeRequest(url, opt) {
    return new Promise((resolve, reject) => {
      const binary = opt && opt.responseType === 'arraybuffer';
      const methodName = binary && global.NativeHTTP && global.NativeHTTP.requestBinary ? 'requestBinary' : 'request';
      if (!global.NativeHTTP || !global.NativeHTTP[methodName]) return reject(new Error('sin puente'));
      const id = 'r' + (++rid);
      pending.set(id, { resolve, reject });
      try {
        global.NativeHTTP[methodName](id, (opt && opt.method) || 'GET', url, JSON.stringify((opt && opt.headers) || {}), (opt && opt.body) || '');
      } catch (e) {
        pending.delete(id);
        reject(e);
      }
      setTimeout(() => {
        if (pending.has(id)) { pending.delete(id); reject(new Error('tiempo de espera agotado')); }
      }, 35000);
    });
  }

  async function fetchDirect(url, opt) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 25000);
    try {
      const r = await fetch(url, {
        method: (opt && opt.method) || 'GET',
        headers: (opt && opt.headers) || {},
        body: (opt && opt.body) || undefined,
        signal: ctrl.signal
      });
      if (opt && opt.responseType === 'arraybuffer') {
        const bytes = new Uint8Array(await r.arrayBuffer());
        return { status: r.status, body: bytesToBase64(bytes), encoding: 'base64', url: r.url || url };
      }
      const body = await r.text();
      return { status: r.status, body, url: r.url || url };
    } finally { clearTimeout(t); }
  }

  async function request(url, opt) {
    opt = opt || {};
    const cacheKey = url + '|' + (opt.method || 'GET') + '|' + (opt.body || '') + '|' + (opt.responseType || 'text') + '|' + JSON.stringify(opt.headers || {});
    const hit = cGet(cacheKey);
    if (hit) return hit;
    const requestKey = cacheKey;
    if (inflight.has(requestKey)) return inflight.get(requestKey);
    let task;
    task = (async () => {
      try {
        let res;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            res = global.NativeHTTP && ((opt.responseType === 'arraybuffer' && global.NativeHTTP.requestBinary) || global.NativeHTTP.request)
              ? await nativeRequest(url, opt) : await fetchDirect(url, opt);
          } catch (e) {
            if (attempt === 1) throw e;
            await new Promise((resolve) => setTimeout(resolve, 300));
            continue;
          }
          if (res && res.status >= 200 && res.status < 400) break;
          if (attempt === 0 && (!res || res.status === 429 || res.status >= 500)) {
            await new Promise((resolve) => setTimeout(resolve, res && res.status === 429 ? 1400 : 500));
            continue;
          }
          break;
        }
        if (res && res.status >= 200 && res.status < 400) {
          cSet(cacheKey, res, opt.ttl || 5 * 60000);
          return res;
        }
        const err = new Error('HTTP ' + ((res && res.status) || 0) + (res && res.error ? ' · ' + res.error : ''));
        err.status = res && res.status;
        throw err;
      } finally {
        if (inflight.get(requestKey) === task) inflight.delete(requestKey);
      }
    })();
    inflight.set(requestKey, task);
    return task;
  }

  const getText = async (url, opt) => (await request(url, opt)).body;
  function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return global.btoa(binary);
  }
  function base64ToBytes(value) {
    const binary = global.atob(value || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  async function getBytes(url, opt) {
    const options = Object.assign({}, opt || {}, { responseType: 'arraybuffer' });
    const response = await request(url, options);
    if (response.encoding !== 'base64' || typeof response.body !== 'string') {
      throw new Error('La respuesta binaria no es válida');
    }
    return { status: response.status, bytes: base64ToBytes(response.body) };
  }
  async function sha256Hex(value) {
    if (global.NativeHTTP && typeof global.NativeHTTP.sha256Hex === 'function') {
      return global.NativeHTTP.sha256Hex(String(value));
    }
    if (!global.crypto || !global.crypto.subtle) throw new Error('No se puede calcular la clave del índice Hitomi');
    const digest = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
    return Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  // MangaDex limita la API a ~5 solicitudes/s por IP; espaciamos los inicios sin serializar las respuestas.
  let mdQueue = Promise.resolve();
  let mdLastRequestAt = 0;
  const mdGet = (url, opt) => {
    const scheduled = mdQueue.then(async () => {
      const wait = Math.max(0, 220 - (Date.now() - mdLastRequestAt));
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      mdLastRequestAt = Date.now();
    });
    mdQueue = scheduled.catch(() => {});
    return scheduled.then(() => {
      opt = opt || {};
      opt.headers = Object.assign({ 'User-Agent': APP_UA, Accept: 'application/json' }, opt.headers || {});
      return request(url, opt);
    });
  };
  const getJson = async (url, opt) => JSON.parse((await request(url, opt)).body);
  const mdJson = async (url, opt) => JSON.parse((await mdGet(url, opt)).body);

  function doc(html) {
    return new DOMParser().parseFromString(html, 'text/html');
  }
  const abs = (base, href) => {
    try { return new URL(href, base).toString(); } catch (e) { return href; }
  };

  /* ---------------- modelo común ---------------- */
  function manga(o) {
    return {
      src: o.src, id: String(o.id), title: o.title || 'Sin título', cover: o.cover || '',
      status: o.status || '', year: o.year || '', type: o.type || '', genres: o.genres || [],
      desc: o.desc || '', rating: o.rating || null, chapters: o.chapters || null,
      updated: o.updated || '', lang: o.lang || ''
    };
  }
  function chapter(o) {
    return {
      src: o.src, id: String(o.id), mangaId: String(o.mangaId), num: Number(o.num) || 0,
      label: o.label || ('Cap. ' + (o.num || '?')), title: o.title || '', lang: o.lang || '',
      date: o.date || 0, group: o.group || '', pages: o.pages || 0, external: !!o.external,
      alternates: Array.isArray(o.alternates) ? o.alternates : []
    };
  }

  /* =========================================================
     MangaDex
     ========================================================= */
  const MD_SRC = 'mangadex';
  const mdCache = { tags: null };

  async function mdTags() {
    if (mdCache.tags) return mdCache.tags;
    const j = JSON.parse((await mdGet(MD + '/manga/tag', { ttl: 60 * 60000 })).body);
    const map = {};
    (j.data || []).forEach((t) => {
      const en = (t.attributes.name && t.attributes.name.en) || '';
      if (en) map[en.toLowerCase()] = t.id;
    });
    mdCache.tags = map;
    return map;
  }

  function mdTitle(t) {
    if (!t) return 'Sin título';
    const order = ['es', 'es-la', 'en', 'ja-ro', 'ko-ro', 'zh-ro', 'ja', 'ko', 'zh'];
    for (const k of order) if (t[k]) return t[k];
    const k = Object.keys(t)[0];
    return k ? t[k] : 'Sin título';
  }
  function mdCover(m) {
    const rel = (m.relationships || []).find((r) => r.type === 'cover_art');
    const f = rel && rel.attributes && rel.attributes.fileName;
    return f ? 'https://uploads.mangadex.org/covers/' + m.id + '/' + f + '.512.jpg' : '';
  }
  function mdNorm(m) {
    const a = m.attributes || {};
    const rels = m.relationships || [];
    const author = rels.filter((r) => r.type === 'author').map((r) => r.attributes && r.attributes.name).filter(Boolean);
    return manga({
      src: MD_SRC, id: m.id, title: mdTitle(a.title),
      cover: mdCover(m), status: statusEs(a.status), year: a.year || '',
      type: a.originalLanguage === 'ko' ? 'Manhwa' : a.originalLanguage === 'zh' ? 'Manhua' : 'Manga',
      genres: (a.tags || []).map((t) => (t.attributes.name && t.attributes.name.es) || (t.attributes.name && t.attributes.name.en) || '').filter(Boolean),
      desc: strip((a.description && (a.description.es || a.description.en)) || ''),
      chapters: a.lastChapter ? Number(a.lastChapter) || null : null,
      updated: a.updatedAt || '', lang: a.originalLanguage, author: author[0] || ''
    });
  }

  const mdPageBackups = new Map();
  const MD_LANGS = {
    es: ['es', 'es-la'], en: ['en'], 'pt-br': ['pt-br'], fr: ['fr'],
    ja: ['ja'], ko: ['ko'], 'zh-hans': ['zh'], 'zh-hant': ['zh-hk']
  };

  const mangadex = {
    id: MD_SRC, name: 'MangaDex', tag: 'ES · EN', color: '#ff6ba8',
    capabilities: { sortOrders: ['latest', 'rating', 'popularity'], types: ['todos', 'manga', 'manhwa', 'manhua'], searchPagination: true, browsePagination: true, genreIndex: true, tagSearch: true, reader: true, pageReader: true, metaOnly: false },
    async ping() { await mdGet(MD + '/manga?limit=1', { ttl: 30000 }); return true; },

    async home() {
      const base = { limit: 12, 'includes[]': ['cover_art'], 'contentRating[]': ['safe','suggestive'], hasAvailableChapters: true };
      const [trend, manhwa, manga, manhua, latest] = await Promise.allSettled([
        mdJson(MD + '/manga' + qs({ ...base, limit: 6, 'order[followedCount]': 'desc', 'originalLanguage[]': ['ko'] })),
        mdJson(MD + '/manga' + qs({ ...base, 'order[followedCount]': 'desc', 'originalLanguage[]': ['ko'] })),
        mdJson(MD + '/manga' + qs({ ...base, 'order[rating]': 'desc', 'originalLanguage[]': ['ja'] })),
        mdJson(MD + '/manga' + qs({ ...base, 'order[followedCount]': 'desc', 'originalLanguage[]': ['zh'] })),
        mdJson(MD + '/manga' + qs({ ...base, 'order[latestUploadedChapter]': 'desc' }))
      ]);
      const pick = (r) => (r.status === 'fulfilled' && r.value && r.value.data ? r.value.data.map(mdNorm) : []);
      return {
        hero: pick(trend),
        rows: [
          { title: 'Manhwa en tendencia', items: pick(manhwa), href: '#/catalog?src=mangadex&type=manhwa' },
          { title: 'Manga popular', items: pick(manga), href: '#/catalog?src=mangadex&type=manga' },
          { title: 'Manhua del momento', items: pick(manhua), href: '#/catalog?src=mangadex&type=manhua' },
          { title: 'Recién actualizado', items: pick(latest), href: '#/catalog?src=mangadex&order=latest' }
        ]
      };
    },

    async browse(o) {
      o = o || {};
      const limit = 24;
      const p = { limit, offset: safePage(o.page) * limit, 'includes[]': ['cover_art'], 'contentRating[]': ['safe','suggestive'], hasAvailableChapters: true };
      if (o.type === 'manhwa') p['originalLanguage[]'] = ['ko'];
      if (o.type === 'manga') p['originalLanguage[]'] = ['ja'];
      if (o.type === 'manhua') p['originalLanguage[]'] = ['zh'];
      if (o.order === 'latest') p['order[latestUploadedChapter]'] = 'desc';
      else if (o.order === 'rating') p['order[rating]'] = 'desc';
      else p['order[followedCount]'] = 'desc';
      if (o.genre) {
        const tags = await mdTags();
        const id = tags[String(o.genre).toLowerCase()];
        if (id) p['includedTags[]'] = [id];
        else return { items: [], hasMore: false };
      }
      const j = JSON.parse((await mdGet(MD + '/manga' + qs(p))).body);
      return { items: (j.data || []).map(mdNorm), hasMore: (j.data || []).length >= limit };
    },

    async search(q, page) {
      const limit = 24;
      const p = { limit, offset: safePage(page) * limit, title: q, 'includes[]': ['cover_art'], 'contentRating[]': ['safe','suggestive'] };
      const j = JSON.parse((await mdGet(MD + '/manga' + qs(p))).body);
      return { items: (j.data || []).map(mdNorm), hasMore: (j.data || []).length >= limit };
    },

    async detail(id, options) {
      const j = JSON.parse((await mdGet(MD + '/manga/' + id + qs({ 'includes[]': ['cover_art','author','artist'] }))).body);
      const m = mdNorm(j.data);
      const m2 = { ...m, desc: strip((j.data.attributes.description && (j.data.attributes.description.es || j.data.attributes.description.en)) || '') };
      const selectedLang = (options && options.chapterLang) || 'es';
      const translatedLanguages = MD_LANGS[selectedLang];
      let feed = { data: [] }, feedTruncated = false, feedWarning = '';
      try {
        const feedParams = {
          'translatedLanguage[]': ['es','es-la','en'],
          'order[chapter]': 'asc', includeExternalUrl: 0, includeEmptyPages: 0
        };
        if (selectedLang === 'all') delete feedParams['translatedLanguage[]'];
        else feedParams['translatedLanguage[]'] = translatedLanguages || MD_LANGS.es;
        const pageSize = 500, maxPages = 40;
        let total = Infinity, pagesFetched = 0;
        feed.data = [];
        while (pagesFetched < maxPages) {
          const offset = pagesFetched * pageSize;
          const batch = await mdJson(MD + '/manga/' + encodeURIComponent(id) + '/feed' + qs(Object.assign({}, feedParams, { limit: pageSize, offset })), { ttl: 3 * 60000 });
          if (!batch || !Array.isArray(batch.data)) throw new Error('MangaDex devolvió una lista de capítulos no válida.');
          feed.data.push(...batch.data);
          pagesFetched++;
          const declaredTotal = Number(batch.total);
          if (Number.isFinite(declaredTotal) && declaredTotal >= 0) total = declaredTotal;
          if (!batch.data.length || batch.data.length < pageSize || pagesFetched * pageSize >= total) break;
        }
        feedTruncated = pagesFetched === maxPages && feed.data.length >= maxPages * pageSize && feed.data.length < total;
        if (feedTruncated) feedWarning = 'La fuente tiene más de ' + feed.data.length.toLocaleString('es') + ' capítulos; se muestran los primeros por límite de seguridad.';
      } catch (e) {
        feedWarning = feed.data.length
          ? 'No se pudieron cargar todos los capítulos; se conserva la parte disponible. ' + (e.message || '')
          : 'No se pudo cargar la lista de capítulos. Reintenta la ficha más tarde.';
      }

      const seen = {};
      const list = [];
      (feed.data || []).forEach((c) => {
        const a = c.attributes || {};
        if (a.externalUrl) return;
        const num = parseFloat(a.chapter);
        const key = isNaN(num) ? 'c' + c.id : String(num);
        const lang = a.translatedLanguage || '';
        const dedupeKey = selectedLang === 'all' ? key + '|' + lang : key;
        const prev = seen[dedupeKey];
        const langRank = (l) => (l === 'es' ? 0 : l === 'es-la' ? 1 : l === 'en' ? 2 : 3);
        if (prev && langRank(prev.lang) <= langRank(a.translatedLanguage)) return;
        const item = chapter({
          src: MD_SRC, id: c.id, mangaId: id, num: isNaN(num) ? 0 : num,
          label: a.chapter ? 'Cap. ' + a.chapter : (a.title || 'Oneshot'),
          title: a.title || '', lang: a.translatedLanguage, date: a.publishAt ? Date.parse(a.publishAt) : 0,
          pages: a.pages || 0
        });
        if (prev) { list[list.indexOf(prev)] = item; } else { list.push(item); }
        seen[dedupeKey] = item;
      });
      list.sort((a, b) => a.num - b.num || String(a.lang).localeCompare(String(b.lang)));
      if (feedWarning) m2.chapterListWarning = feedWarning;
      m2.chapterListTruncated = feedTruncated;
      let stats = null;
      try {
        const s = JSON.parse((await mdGet(MD + '/statistics/manga/' + id, { ttl: 10 * 60000 })).body);
        const st = s.statistics && s.statistics[id];
        if (st) stats = { rating: st.rating && st.rating.bayesian ? Number(st.rating.bayesian.toFixed(2)) : null, follows: st.follows };
      } catch (e) {}
      return { manga: { ...m2, rating: stats && stats.rating ? stats.rating : m.rating, follows: stats && stats.follows }, chapters: list };
    },

    async pages(chapterId, mangaId, opt) {
      const j = await mdJson(MD + '/at-home/server/' + encodeURIComponent(chapterId), { ttl: 60000 });
      const chapter = j && j.chapter;
      if (!chapter || typeof chapter !== 'object') throw new Error('MangaDex devolvió datos de capítulo incompletos.');
      let host;
      try {
        const parsedHost = new URL(j && j.baseUrl);
        if (parsedHost.protocol !== 'https:' || !(parsedHost.hostname === 'uploads.mangadex.org' || parsedHost.hostname === 'mangadex.network' || parsedHost.hostname.endsWith('.mangadex.network'))) throw new Error();
        host = parsedHost.origin;
      } catch (_) { throw new Error('MangaDex devolvió un servidor de páginas no permitido.'); }
      const hash = String(chapter.hash || '');
      if (!/^[a-f0-9]{32}$/i.test(hash)) throw new Error('MangaDex devolvió un hash de capítulo no válido.');
      const useSaver = !!(opt && opt.saver);
      const files = (useSaver ? chapter.dataSaver : chapter.data) || [];
      if (!Array.isArray(files) || !files.length) throw new Error('MangaDex no entregó páginas para este capítulo.');
      const safeFile = (file) => typeof file === 'string' && file.length <= 240 && !/[\/\\\u0000-\u001f]/.test(file) && file !== '.' && file !== '..';
      if (files.some((file) => !safeFile(file))) throw new Error('MangaDex devolvió un nombre de página no válido.');
      const makeUrl = (file, saver) => host + (saver ? '/data-saver/' : '/data/') + hash + '/' + encodeURIComponent(file);
      const urls = files.map((file) => makeUrl(file, useSaver));
      const saverFiles = Array.isArray(chapter.dataSaver) ? chapter.dataSaver : [];
      if (!useSaver && saverFiles.length === files.length) {
        if (saverFiles.some((file) => !safeFile(file))) throw new Error('MangaDex devolvió una copia de página no válida.');
        mdPageBackups.set(chapterId, saverFiles.map((file) => makeUrl(file, true)));
        if (mdPageBackups.size > 24) mdPageBackups.delete(mdPageBackups.keys().next().value);
      } else {
        mdPageBackups.delete(chapterId);
      }
      return urls;
    },

    async pageFallback(chapterId, pageIndex) {
      const pages = mdPageBackups.get(chapterId) || [];
      return pages[pageIndex] || null;
    },

    genres() {
      const pairs = [
        ['Acción', 'Action'], ['Aventura', 'Adventure'], ['Comedia', 'Comedy'], ['Drama', 'Drama'],
        ['Fantasía', 'Fantasy'], ['Romance', 'Romance'], ['Recuentos de la vida', 'Slice of Life'],
        ['Terror', 'Horror'], ['Misterio', 'Mystery'], ['Psicológico', 'Psychological'],
        ['Sobrenatural', 'Supernatural'], ['Tragedia', 'Tragedy'], ['Ciencia ficción', 'Sci-Fi'],
        ['Deportes', 'Sports'], ['Artes marciales', 'Martial Arts'], ['Gore', 'Gore'],
        ['Histórico', 'Historical'], ['Mecha', 'Mecha'], ['Música', 'Music'], ['Isekai', 'Isekai'],
        ['Supervivencia', 'Survival'], ['Thriller', 'Thriller'], ['Harem', 'Harem'], ['Ecchi', 'Ecchi'],
        ['Reencarnación', 'Reincarnation'], ['Vida escolar', 'School Life'], ['Magia', 'Magic'],
        ['Demonios', 'Demons'], ['Monstruos', 'Monsters'], ['Cocina', 'Cooking']
      ];
      return pairs.map(([name, id]) => ({ name, id }));
    }
  };

  /* =========================================================
     ManhwaWeb (español)
     ========================================================= */
  const MW_SRC = 'manhwaweb';
  const MW_GENRES = [
    { id: '3', name: 'Acción' }, { id: '29', name: 'Aventura' }, { id: '18', name: 'Comedia' },
    { id: '1', name: 'Drama' }, { id: '42', name: 'Recuentos de la vida' }, { id: '2', name: 'Romance' },
    { id: '5', name: 'Venganza' }, { id: '6', name: 'Harem' }, { id: '23', name: 'Fantasía' },
    { id: '31', name: 'Sobrenatural' }, { id: '25', name: 'Tragedia' }, { id: '43', name: 'Psicológico' },
    { id: '32', name: 'Horror' }, { id: '44', name: 'Thriller' }, { id: '28', name: 'Historias cortas' },
    { id: '30', name: 'Ecchi' }, { id: '34', name: 'Gore' }, { id: '27', name: 'Girls love' },
    { id: '45', name: 'Boys love' }, { id: '41', name: 'Reencarnación' }, { id: '37', name: 'Sistema de niveles' },
    { id: '33', name: 'Ciencia ficción' }, { id: '38', name: 'Apocalíptico' }, { id: '39', name: 'Artes marciales' },
    { id: '40', name: 'Superpoderes' }, { id: '35', name: 'Cultivación' }
  ];
  const mwName = (g) => g.name_esp || g.the_real_name || g.name || 'Sin título';
  const mwType = (g) => {
    const t = String(g._tipo || '').toLowerCase();
    if (t.indexOf('manhua') >= 0) return 'Manhua';
    if (t.indexOf('manhwa') >= 0) return 'Manhwa';
    return 'Manhwa';
  };
  const mwNorm = (g) => manga({
    src: MW_SRC, id: g.real_id || g._id, title: mwName(g),
    cover: g._imagen || g.img || '', status: statusEs(g._status || g.estado),
    type: mwType(g), desc: strip(g._sinopsis || ''),
    genres: (g._categoris || []).map((id) => (MW_GENRES.find((x) => x.id === String(id)) || {}).name).filter(Boolean),
    chapters: g._numero_cap || g.numero_cap_esp || null,
    year: (g._creation || '').slice(0, 4), lang: 'es',
    updated: g.updatedAt || g.create || ''
  });

  const manhwaweb = {
    id: MW_SRC, name: 'ManhwaWeb', tag: 'ES', color: '#a06bff',
    capabilities: { sortOrders: [], types: ['todos', 'manhwa', 'manhua'], searchPagination: true, browsePagination: true, genreIndex: true, tagSearch: false, reader: true, pageReader: true, metaOnly: false, browseOrder: false },
    async ping() { await getJson(MW + '/manhwa/library?page=0&buscar=&estado=&tipo=&erotico=no&demografia=&genders=', { ttl: 30000 }); return true; },

    async home() {
      const lib = (p) => getJson(MW + '/manhwa/library?page=' + p + '&buscar=&estado=&tipo=&erotico=no&demografia=&genders=', { ttl: 5 * 60000 });
      const [p0, p1, latest] = await Promise.allSettled([lib(0), lib(1), getJson(MW + '/latest/new-manhwa', { ttl: 2 * 60000 })]);
      if (p0.status !== 'fulfilled' && p1.status !== 'fulfilled' && latest.status !== 'fulfilled') throw p0.reason || p1.reason || latest.reason || new Error('Fuente temporalmente no disponible');
      const items0 = p0.status === 'fulfilled' ? (p0.value.data || []).map(mwNorm) : [];
      const items1 = p1.status === 'fulfilled' ? (p1.value.data || []).map(mwNorm) : [];
      let recents = [];
      if (latest.status === 'fulfilled') {
        const arr = (latest.value.manhwas && latest.value.manhwas._manhwas) || [];
        const seen = {};
        arr.forEach((x) => {
          const id = x.id_manhwa || x.id_rel;
          if (!id || seen[id]) return;
          seen[id] = 1;
          recents.push(manga({
            src: MW_SRC, id, title: x.name_manhwa || 'Sin título', cover: x.img || '',
            status: 'Publicándose', type: mwType(x), lang: 'es', chapters: x.chapter || null,
            updated: x.create || ''
          }));
        });
      }
      return {
        hero: items0.slice(0, 5),
        rows: [
          { title: 'Actualizados hoy', items: recents.slice(0, 14), href: '#/catalog?src=manhwaweb&shelf=0' },
          { title: 'Catálogo de ManhwaWeb', items: items0, href: '#/catalog?src=manhwaweb' },
          { title: 'Más del catálogo', items: items1, href: '#/catalog?src=manhwaweb&shelf=2' }
        ]
      };
    },

    async browse(o) {
      o = o || {};
      const page = o.page || 0;
      let url = MW + '/manhwa/library?page=' + page + '&buscar=&estado=&tipo=&erotico=no&demografia=&genders=';
      if (o.genre) url += encodeURIComponent(o.genre);
      const j = await getJson(url, { ttl: 4 * 60000 });
      const rawItems = j.data || [];
      let items = rawItems.map(mwNorm);
      if (o.type && o.type !== 'todos') {
        const want = o.type === 'manhua' ? 'Manhua' : 'Manhwa';
        items = items.filter((x) => x.type === want);
      }
      return { items, hasMore: rawItems.length >= 18 };
    },

    async search(q, page) {
      const j = await getJson(MW + '/manhwa/library?page=' + (page || 0) + '&buscar=' + encodeURIComponent(q) + '&estado=&tipo=&erotico=no&demografia=&genders=', { ttl: 2 * 60000 });
      return { items: (j.data || []).map(mwNorm), hasMore: (j.data || []).length >= 18 };
    },

    async detail(id) {
      const j = await getJson(MW + '/manhwa/see/' + encodeURIComponent(id), { ttl: 3 * 60000 });
      const m = mwNorm(j);
      const chapters = (j.chapters || []).map((c) => {
        const versions = (c.versions || []).filter((v) => v && v.link);
        const version = versions[0] || {};
        const link = version.link || c.link || '';
        // The API link is canonical: some chapter IDs have _01, while others do not.
        // Appending a default _01 turns valid IDs such as "...-1" into HTTP 404s.
        const chapterIdFromLink = (value) => {
          if (!value) return '';
          try { return decodeURIComponent(new URL(value, 'https://manhwaweb.com').pathname.split('/').filter(Boolean).pop() || ''); }
          catch (e) { return String(value).split('/').filter(Boolean).pop() || ''; }
        };
        const canonicalId = chapterIdFromLink(link) || (id + '-' + c.chapter);
        const num = Number(c.chapter) || 0;
        return chapter({
          src: MW_SRC, id: canonicalId, mangaId: id, num,
          label: 'Cap. ' + c.chapter, date: c.create || 0,
          group: (version.joint && version.joint[0] && version.joint[0].name) || '',
          pages: (c.img || []).length,
          alternates: versions.slice(1).map((v) => ({
            id: chapterIdFromLink(v.link),
            group: (v.joint && v.joint[0] && v.joint[0].name) || ''
          })).filter((v) => v.id)
        });
      });
      chapters.sort((a, b) => a.num - b.num);
      return { manga: m, chapters };
    },

    async pages(chapterId, mangaId, opt, chapterData) {
      const candidates = [{ id: chapterId, group: '' }].concat((chapterData && chapterData.alternates) || []);
      let lastError;
      for (const candidate of candidates) {
        try {
          const j = await getJson(MW + '/chapters/see_new/' + encodeURIComponent(candidate.id), { ttl: 60000 });
          const images = (j.img || []).map((u) => String(u).replace(/^http:\/\//, 'https://')).filter(Boolean);
          if (images.length) {
            if (chapterData && candidate.id !== chapterId && candidate.group) chapterData.group = candidate.group;
            return images;
          }
        } catch (e) { lastError = e; }
      }
      if (lastError) throw lastError;
      return [];
    },

    genres() { return MW_GENRES.slice(); }
  };

  /* =========================================================
     MangaPill (inglés)
     ========================================================= */
  const MP_SRC = 'mangapill';
  const MP_GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Sci-Fi', 'Slice of Life', 'Horror', 'Mystery', 'Psychological', 'Supernatural', 'Sports', 'Martial Arts', 'Historical', 'Mecha', 'Music', 'Thriller', 'Isekai', 'Shounen', 'Seinen', 'Shoujo', 'Josei'];

  function mpCards(html) {
    const d = doc(html);
    const out = [];
    const seen = {};
    d.querySelectorAll('a[href^="/manga/"]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const m = href.match(/^\/manga\/(\d+)\/([^/?#]+)/);
      if (!m) return;
      const id = m[1] + '/' + m[2];
      if (seen[id]) return;
      const box = a.closest('div');
      const img = (box && box.querySelector('img')) || a.querySelector('img');
      const titleEl = box && box.querySelector('.font-black, .line-clamp-2');
      const title = (titleEl && titleEl.textContent.trim()) || (img && img.getAttribute('alt')) || '';
      if (!title) return;
      seen[id] = 1;
      out.push(manga({
        src: MP_SRC, id, title: title.replace(/\s+/g, ' ').trim(),
        cover: (img && (img.getAttribute('data-src') || img.getAttribute('src'))) || '',
        type: 'Manga', lang: 'en'
      }));
    });
    return out;
  }

  function mpHasNext(html) {
    const d = doc(html);
    if (d.querySelector('a[rel="next"], a[aria-label="Next"]')) return true;
    return Array.from(d.querySelectorAll('a[href*="page="]'))
      .some((a) => a.textContent.trim().toLowerCase() === 'next');
  }

  const mangapill = {
    id: MP_SRC, name: 'MangaPill', tag: 'EN', color: '#62c8c1',
    capabilities: { sortOrders: [], types: ['todos', 'manga'], searchPagination: true, browsePagination: true, genreIndex: true, tagSearch: false, reader: true, pageReader: true, metaOnly: false, browseOrder: false },
    async ping() { await getText(MP + '/search?q=one', { ttl: 30000 }); return true; },

    async home() {
      const [home, action, romance] = await Promise.allSettled([
        getText(MP + '/', { ttl: 10 * 60000 }),
        getText(MP + '/search?genre=Action', { ttl: 10 * 60000 }),
        getText(MP + '/search?genre=Romance', { ttl: 10 * 60000 })
      ]);
      const a = home.status === 'fulfilled' ? mpCards(home.value) : [];
      const b = action.status === 'fulfilled' ? mpCards(action.value) : [];
      const c = romance.status === 'fulfilled' ? mpCards(romance.value) : [];
      return {
        hero: a.slice(0, 5),
        rows: [
          { title: 'Populares ahora', items: a.slice(0, 14), href: '#/catalog?src=mangapill' },
          { title: 'Acción y aventura', items: b.slice(0, 14), href: '#/catalog?src=mangapill&genre=Action' },
          { title: 'Romance', items: c.slice(0, 14), href: '#/catalog?src=mangapill&genre=Romance' }
        ]
      };
    },

    async browse(o) {
      o = o || {};
      let url = MP + '/search?';
      const p = [];
      if (o.genre) p.push('genre=' + encodeURIComponent(o.genre));
      p.push('type=' + encodeURIComponent(o.type && o.type !== 'todos' ? o.type : 'manga'));
      if (o.page) p.push('page=' + (o.page + 1));
      url += p.join('&');
      const html = await getText(url, { ttl: 5 * 60000 });
      const items = mpCards(html);
      return { items, hasMore: mpHasNext(html) };
    },

    async search(q, page) {
      const url = MP + '/search?q=' + encodeURIComponent(q) + (page ? '&page=' + (page + 1) : '');
      const html = await getText(url, { ttl: 3 * 60000 });
      const items = mpCards(html);
      return { items, hasMore: mpHasNext(html) };
    },

    async detail(id) {
      const url = MP + '/manga/' + id;
      const html = await getText(url, { ttl: 5 * 60000 });
      const d = doc(html);
      const title = (d.querySelector('h1') && d.querySelector('h1').textContent.trim()) || id;
      const img = d.querySelector('img[data-src], .flex img');
      const cover = img ? (img.getAttribute('data-src') || img.getAttribute('src')) : '';
      let desc = '';
      const syn = d.querySelector('.text-secondary, p.text-sm');
      if (syn) desc = syn.textContent.trim();
      const genres = [];
      d.querySelectorAll('a[href*="genre="]').forEach((a) => {
        const t = a.textContent.trim();
        if (t && genres.indexOf(t) < 0) genres.push(t);
      });
      const chapters = [];
      d.querySelectorAll('a[href^="/chapters/"]').forEach((a) => {
        const href = (a.getAttribute('href') || '').replace(/^\//, '');
        const txt = a.textContent.replace(/\s+/g, ' ').trim();
        const numM = txt.match(/\bchapter\s*#?\s*([\d.]+)/i) || txt.match(/([\d.]+)/);
        chapters.push(chapter({
          src: MP_SRC, id: href, mangaId: id,
          num: numM ? parseFloat(numM[1]) : 0,
          label: txt || 'Capítulo', lang: 'en'
        }));
      });
      chapters.sort((a, b) => a.num - b.num);
      return {
        manga: manga({ src: MP_SRC, id, title, cover, desc, genres, type: 'Manga', lang: 'en', status: '', chapters: chapters.length }),
        chapters
      };
    },

    async pages(chapterId) {
      const html = await getText(MP + '/' + chapterId, { ttl: 60000 });
      const d = doc(html);
      const out = [];
      d.querySelectorAll('img.js-page, img[data-src]').forEach((img) => {
        const src = img.getAttribute('data-src') || img.getAttribute('src');
        if (src && /\.(jpe?g|png|webp|gif)/i.test(src) && out.indexOf(src) < 0) out.push(src);
      });
      return out;
    },

    genres() { return MP_GENRES.map((g) => ({ name: g, id: g })); }
  };

  /* =========================================================
     AniList (descubrir / metadatos)
     ========================================================= */
  const AL_SRC = 'anilist';
  const AL_GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Horror', 'Mystery', 'Psychological', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller', 'Mecha', 'Music', 'Ecchi', 'Historical'];

  async function alQuery(query, variables) {
    const res = await request(AL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: variables || {} }),
      ttl: 10 * 60000
    });
    const j = JSON.parse(res.body);
    if (j.errors && j.errors.length) throw new Error(j.errors[0].message || 'AniList error');
    return j.data;
  }

  const AL_FIELDS = 'id title{romaji english native} description(asHtml:false) genres coverImage{extraLarge large} bannerImage chapters status averageScore startDate{year} format countryOfOrigin';
  function alNorm(m) {
    return manga({
      src: AL_SRC, id: String(m.id),
      title: (m.title && (m.title.english || m.title.romaji || m.title.native)) || 'Sin título',
      cover: (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || '',
      desc: strip(m.description || ''), genres: m.genres || [],
      status: statusEs(m.status), year: (m.startDate && m.startDate.year) || '',
      type: m.countryOfOrigin === 'KR' ? 'Manhwa' : m.countryOfOrigin === 'CN' ? 'Manhua' : 'Manga',
      rating: m.averageScore ? (m.averageScore / 10).toFixed(1) : null,
      chapters: m.chapters || null, lang: 'multi', banner: m.bannerImage || ''
    });
  }

  const anilist = {
    id: AL_SRC, name: 'AniList', tag: 'Descubrir', color: '#5aa9ff', metaOnly: true,
    capabilities: { sortOrders: ['popularity', 'rating'], types: ['todos', 'manga', 'manhwa', 'manhua'], searchPagination: true, browsePagination: true, genreIndex: true, tagSearch: false, reader: false, pageReader: false, metaOnly: true, latest: false },
    async ping() { await alQuery('query{Page(perPage:1){media(type:MANGA){id}}}'); return true; },

    async home() {
      const q = 'query($sort:[MediaSort]){Page(perPage:12){media(type:MANGA,isAdult:false,sort:$sort){' + AL_FIELDS + '}}}';
      const [trend, pop, korean] = await Promise.allSettled([
        alQuery(q, { sort: ['TRENDING_DESC'] }),
        alQuery(q, { sort: ['POPULARITY_DESC'] }),
        alQuery('query{Page(perPage:12){media(type:MANGA,isAdult:false,countryOfOrigin:"KR",sort:POPULARITY_DESC){' + AL_FIELDS + '}}}')
      ]);
      const pick = (r) => (r.status === 'fulfilled' && r.value && r.value.Page ? r.value.Page.media.map(alNorm) : []);
      return {
        hero: pick(trend).slice(0, 5),
        rows: [
          { title: 'Tendencias mundiales', items: pick(trend), href: '#/catalog?src=anilist' },
          { title: 'Manhwa coreano', items: pick(korean), href: '#/catalog?src=anilist&type=manhwa' },
          { title: 'Los más populares', items: pick(pop), href: '#/catalog?src=anilist&order=rating' }
        ]
      };
    },

    async browse(o) {
      o = o || {};
      const vars = { page: (o.page || 0) + 1 };
      const decl = ['$page:Int'];
      const filters = ['type:MANGA', 'isAdult:false'];
      filters.push(o.order === 'rating' ? 'sort:SCORE_DESC' : 'sort:POPULARITY_DESC');
      if (o.genre) { filters.push('genre:$genre'); decl.push('$genre:String'); vars.genre = o.genre; }
      if (o.type === 'manhwa') filters.push('countryOfOrigin:"KR"');
      if (o.type === 'manhua') filters.push('countryOfOrigin:"CN"');
      if (o.type === 'manga') filters.push('countryOfOrigin:"JP"');
      const q = 'query(' + decl.join(',') + '){Page(page:$page,perPage:24){pageInfo{hasNextPage} media(' +
        filters.join(',') + '){' + AL_FIELDS + '}}}';
      const d = await alQuery(q, vars);
      return { items: d.Page.media.map(alNorm), hasMore: !!(d.Page.pageInfo && d.Page.pageInfo.hasNextPage) };
    },

    async search(q, page) {
      const query = 'query($q:String,$page:Int){Page(page:$page,perPage:24){pageInfo{hasNextPage} media(type:MANGA,isAdult:false,search:$q){' + AL_FIELDS + '}}}';
      const d = await alQuery(query, { q, page: (page || 0) + 1 });
      return { items: d.Page.media.map(alNorm), hasMore: !!(d.Page.pageInfo && d.Page.pageInfo.hasNextPage) };
    },

    async detail(id) {
      const q = 'query($id:Int){Media(id:$id,type:MANGA){' + AL_FIELDS + ' staff{edges{role node{name{full}}}}}}';
      const d = await alQuery(q, { id: Number(id) });
      const m = alNorm(d.Media);
      m.author = ((d.Media.staff && d.Media.staff.edges) || []).filter((e) => /Story|Art/i.test(e.role || '')).map((e) => e.node.name.full)[0] || '';
      return { manga: m, chapters: [] };
    },

    async pages() { return []; },
    genres() { return AL_GENRES.map((g) => ({ name: g, id: g })); }
  };

  /* =========================================================
     registro de fuentes
     ========================================================= */
  const SOURCES = [mangadex, manhwaweb, mangapill, anilist];
  const byId = (id) => SOURCES.find((s) => s.id === id) || mangadex;
  let adultAccessGuard = () => false;
  const combinedSearchStates = new Map();
  const assertProviderAccess = (source) => {
    if (source && source.adult && !adultAccessGuard()) throw new Error('Acceso +18 desactivado. Activa Proveedores adicionales desde Ajustes antes de consultar esta fuente.');
  };

  /* búsqueda combinada: las fuentes +18 solo se consultan de forma individual */
  async function searchAll(q, _includeAdult, page) {
    const currentPage = Math.max(0, Number(page) || 0);
    const query = String(q || '').trim();
    const list = SOURCES.filter((s) => !s.metaOnly && !s.adult);
    let state = combinedSearchStates.get(query);
    if (!state || currentPage === 0) {
      state = { nextPage: Object.create(null), done: Object.create(null), lastPage: -1 };
      combinedSearchStates.set(query, state);
    }
    const requests = list.map((source) => {
      if (state.done[source.id]) return Promise.resolve({ skipped: true, items: [], hasMore: false });
      const sourcePage = Number(state.nextPage[source.id]) || 0;
      return Promise.resolve().then(() => source.search(query, sourcePage)).then((result) => ({ result, sourcePage }));
    });
    const settled = await Promise.allSettled(requests);
    const items = [];
    const sources = [];
    settled.forEach((entry, index) => {
      const source = list[index];
      if (entry.status === 'fulfilled') {
        const response = entry.value.skipped ? entry.value : entry.value.result;
        items.push(...(response.items || []));
        const hasMore = !!response.hasMore;
        if (!entry.value.skipped) {
          if (hasMore) state.nextPage[source.id] = entry.value.sourcePage + 1;
          else state.done[source.id] = true;
        }
        sources.push({ id: source.id, ok: true, hasMore });
      } else {
        // Leave this provider's cursor unchanged so the next page request retries
        // the page that failed instead of jumping over it.
        sources.push({ id: source.id, ok: false, hasMore: true });
      }
    });
    state.lastPage = currentPage;
    while (combinedSearchStates.size > 8) combinedSearchStates.delete(combinedSearchStates.keys().next().value);
    return { items, hasMore: sources.some((source) => source.hasMore), sources };
  }


  /*
   Transporte explícito: las peticiones de datos pasan por API.net.
   El Referer de las imágenes se configura en el interceptor Android.
   No se instalan hooks globales ni sondas de red al iniciar la app.
   */

  global.API = {
    SOURCES, byId, searchAll,
    setAdultAccessGuard(guard) { adultAccessGuard = typeof guard === 'function' ? guard : () => false; },
    assertProviderAccess,
    registerSource(source) {
      if (!source || !source.id || SOURCES.some((item) => item.id === source.id)) return false;
      if (source.adult) {
        ['ping', 'home', 'browse', 'search', 'genres', 'suggestGenres', 'detail', 'pages'].forEach((name) => {
          const method = source[name];
          if (typeof method !== 'function') return;
          source[name] = function () {
            assertProviderAccess(source);
            return method.apply(source, arguments);
          };
        });
      }
      SOURCES.push(source);
      return true;
    },
    net: { request, getText, getBytes, sha256Hex },
    models: { manga, chapter },
    store, strip, fmtDate, statusEs,
    clearCache() { mem.clear(); },
    mdTags,
    imageHosts: ['img1mw.xyz', 'img2mw.xyz', 'uploads.manhwaweb.com', 'cdn.readdetectiveconan.com', 'uploads.mangadex.org', 'mangadex.network', 's4.anilist.co', 'img.anili.st', 'imagizer.imageshack.com', 'gold-usergeneratedcontent.net', 'leermanhwas.com']
  };
})(window);
