/*
 * Proveedores adicionales +18 para KawaiiManga.
 * Se mantienen fuera de searchAll (adult:true). No resuelve desafíos, CAPTCHA,
 * sesiones, credenciales de terceros ni otros controles de acceso.
 */
(function (global) {
  'use strict';
  const API = global.API;
  if (!API || !API.registerSource || !API.net || !API.models) return;
  const M = API.models.manga, C = API.models.chapter;
  const qs = (obj) => {
    const p = new URLSearchParams();
    Object.keys(obj || {}).forEach((k) => { if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') p.set(k, String(obj[k])); });
    const s = p.toString(); return s ? '?' + s : '';
  };
  const doc = (html) => new DOMParser().parseFromString(String(html || ''), 'text/html');
  const abs = (base, href) => { try { return new URL(href, base).href; } catch (_) { return ''; } };
  const txt = (node) => node ? String(node.textContent || '').replace(/\s+/g, ' ').trim() : '';
  const imageOf = (img) => {
    if (!img) return '';
    const src = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original') || img.getAttribute('src');
    if (src) return src;
    const srcset = img.getAttribute('data-srcset') || img.getAttribute('srcset') || '';
    return srcset.split(',').map((v) => v.trim().split(/\s+/)[0]).filter(Boolean).pop() || '';
  };
  const challenge = (html) => /cf-chl-|cf_chl_|challenge-platform|just a moment\.\.\.|checking your browser|cdn-cgi\/content\?id=|captcha verification|g-recaptcha-response|h-captcha/i.test(String(html || ''));
  async function html(url, opt) {
    const body = await API.net.getText(url, Object.assign({ ttl: 3 * 60000, headers: { Accept: 'text/html,application/xhtml+xml' } }, opt || {}));
    if (challenge(body)) { const e = new Error('La página devolvió un desafío o CAPTCHA. No se intenta omitir; comprueba el acceso en el sitio oficial.'); e.blocked = true; throw e; }
    return body;
  }
  async function json(url, opt) {
    const body = await API.net.getText(url, Object.assign({ ttl: 3 * 60000, headers: { Accept: 'application/json' } }, opt || {}));
    try { return JSON.parse(body); } catch (_) { throw new Error('La respuesta JSON del proveedor no es válida.'); }
  }
  function tagItems(htmlText, base, selectors, idPattern, sourceId) {
    const d = doc(htmlText), out = [], seen = new Set();
    d.querySelectorAll(selectors).forEach((a) => {
      const href = a.getAttribute('href') || '';
      let path = '';
      try { path = new URL(href, base).pathname; } catch (_) { return; }
      if (!idPattern.test(path)) return;
      const id = path.replace(/^\/+|\/+$/g, '');
      const box = a.closest('article, .item, .gallery, .book, .manga, .thumb, li, .col, .card');
      const titleNode = a.querySelector('h1,h2,h3,.title,.name') || (box && box.querySelector('h2,h3,.title,.name'));
      const img = a.querySelector('img') || (box && box.querySelector('img')) || (a.parentElement && a.parentElement.querySelector('img'));
      const title = txt(titleNode) || (img && img.getAttribute('alt')) || txt(a);
      if (!title || seen.has(id)) return;
      seen.add(id);
      out.push(M({ src: sourceId, id, title: title.replace(/\s+/g, ' ').trim(), cover: abs(base, imageOf(img)), type: 'Galería', lang: '' }));
    });
    return out;
  }
  function hasNext(htmlText) {
    const d = doc(htmlText);
    if (d.querySelector('a[rel="next"],a[aria-label="Next"],a[aria-label="Siguiente"],.pagination .next:not(.disabled)')) return true;
    return Array.from(d.querySelectorAll('a')).some((a) => /^(next|next page|siguiente|siguiente página|›|»|→)$/i.test(txt(a)));
  }
  function imageLinks(htmlText, base, options) {
    const d = doc(htmlText), out = [], seen = new Set(), opts = options || {};
    d.querySelectorAll(opts.selector || 'img').forEach((img) => {
      const raw = imageOf(img); if (!raw || /^data:/i.test(raw)) return;
      const url = abs(base, raw);
      if (!url || !/^https?:/i.test(url) || /logo|avatar|banner|sprite|icon|favicon|thumb(?:nail)?/i.test((img.className || '') + ' ' + (img.id || '') + ' ' + url)) return;
      if (!seen.has(url)) { seen.add(url); out.push(url); }
    });
    return out;
  }
  function readerImage(markup, base, selector) {
    const d = doc(markup), candidates = [];
    if (selector) { try { candidates.push(...d.querySelectorAll(selector)); } catch (_) {} }
    candidates.push(...d.querySelectorAll('#img, img[data-src], img[data-lazy-src], .reader img, img'));
    for (const img of candidates) {
      const raw = imageOf(img);
      if (!raw || /^data:/i.test(raw) || /logo|avatar|banner|sprite|icon|thumb(?:nail)?/i.test((img.className || '') + ' ' + (img.id || '') + ' ' + raw)) continue;
      const url = abs(base, raw);
      if (url && /^https?:/i.test(url)) return url;
    }
    return '';
  }
  async function readerImages(urls, selector) {
    const out = [], seen = new Set();
    for (const url of Array.from(new Set(urls || [])).slice(0, 1000)) {
      const body = await html(url, { ttl: 60 * 60000 });
      const image = readerImage(body, url, selector);
      if (!image) throw new Error('La página lectora no publicó una URL de imagen accesible; no se inventa ni se obtiene por vías alternativas.');
      if (!seen.has(image)) { seen.add(image); out.push(image); }
    }
    return out;
  }
  function externalChapter(id, mangaId, src, label, count) {
    return C({ src, id, mangaId, num: 1, label: label || 'Leer', pages: count || 0, external: false });
  }
  const staticGenre = (values) => values.map((name) => ({ id: name, name }));
  const genericTagQuery = (q) => String(q || '').trim().replace(/_/g, ' ');
  function safePage(value) {
    const page = Number(value || 0);
    return Number.isSafeInteger(page) && page >= 0 && page <= 100000 ? page : 0;
  }
  function setBounded(map, key, value, limit) {
    map.delete(key); map.set(key, value);
    while (map.size > limit) map.delete(map.keys().next().value);
  }
  function countPages(markup) {
    const s = String(markup || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const m = s.match(/(?:pages?|page\s+count)\s*[:#-]?\s*(\d+)/i) || s.match(/\b(\d+)\s+pages?\b/i);
    return m ? Number(m[1]) : 0;
  }
  function uniqueLinks(markup, base, selector, pattern) {
    const d = doc(markup), out = [], seen = new Set();
    d.querySelectorAll(selector).forEach((a) => {
      const href = a.getAttribute('href') || '', url = abs(base, href);
      if (!url) return;
      let parsed, origin;
      try { parsed = new URL(url); origin = new URL(base).origin; } catch (_) { return; }
      if (parsed.protocol !== 'https:' || parsed.origin !== origin || (pattern && !pattern.test(parsed.pathname)) || seen.has(url)) return;
      seen.add(url); out.push(url);
    });
    return out;
  }
  function genericDetail(source, base, id, markup, selectors, imageSelector) {
    const d = doc(markup), title = txt(d.querySelector('h1, .title, .gallery-title')) || String(id).split('/').pop();
    const coverImg = d.querySelector('meta[property="og:image"]');
    const cover = (coverImg && coverImg.getAttribute('content')) || abs(base, imageOf(d.querySelector('img')));
    const genres = Array.from(d.querySelectorAll('a[href*="tag"], a[href*="category"], a[href*="content"], a[href*="language"]')).map(txt).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 80);
    const chapters = [];
    d.querySelectorAll(selectors || 'a[href*="chapter"],a[href*="/read/"]').forEach((a, i) => {
      const href = abs(base, a.getAttribute('href')); if (!href || href === base) return;
      const label = txt(a) || 'Capítulo ' + (i + 1);
      if (!chapters.some((c) => c.id === href)) chapters.push(C({ src: source, id: href, mangaId: String(id), num: i + 1, label, pages: 0 }));
    });
    const meta = d.querySelector('meta[name="description"]');
    const desc = (meta && (meta.getAttribute('content') || txt(meta))) || txt(d.querySelector('.description, .synopsis, .summary'));
    return { manga: M({ src: source, id, title, cover, type: 'Galería', genres, desc }), chapters, readerSelector: imageSelector || '' };
  }
  async function genericPages(base, chapterId, selector) {
    const url = /^https?:\/\//i.test(String(chapterId)) ? String(chapterId) : abs(base, chapterId);
    try { if (new URL(url).origin !== new URL(base).origin) throw new Error(); }
    catch (_) { throw new Error('La ruta del lector no pertenece al proveedor seleccionado.'); }
    const body = await html(url, { ttl: 60000 });
    const direct = imageLinks(body, url, { selector: selector || 'img' });
    if (direct.length) return direct;
    const matches = body.match(/https?:\\?\/\\?\/[^"'< >\s]+?\.(?:jpe?g|png|webp)(?:\\?[^" ]*)?/gi) || [];
    const out = matches.map((raw) => raw.replace(/\\\//g, '/').replace(/\\u0026/g, '&')).filter((u) => !/logo|thumb|avatar/i.test(u));
    if (!out.length) throw new Error('La respuesta pública no contiene páginas de imagen legibles.');
    return Array.from(new Set(out));
  }
  function makeHtmlProvider(cfg) {
    const continuations = new Map();
    function pagedUrl(kind, key, page, initialUrl, body) {
      const n = safePage(page), token = kind + '|' + key + '|' + n;
      if (n > 0) {
        const url = continuations.get(token);
        if (!url) throw new Error('La página siguiente no está disponible; carga primero la página anterior.');
        return url;
      }
      return initialUrl;
    }
    async function listing(kind, key, page, initialUrl) {
      const n = safePage(page);
      const url = n > 0 ? pagedUrl(kind, key, n, initialUrl) : initialUrl;
      const body = await html(url);
      let next = '';
      if (cfg.continuationUrl) next = cfg.continuationUrl(body, url) || '';
      else if (hasNext(body)) next = url;
      if (next && cfg.continuationUrl) setBounded(continuations, kind + '|' + key + '|' + (n + 1), next, 160);
      return { items: cfg.cards(body), hasMore: !!next };
    }
    const source = {
      id: cfg.id, name: cfg.name, tag: cfg.tag, color: cfg.color, adult: true,
      capabilities: cfg.capabilities || {},
      async ping() { await html(cfg.base + (cfg.pingPath || '/'), { ttl: 30000 }); return true; },
      async home() { const r = await source.browse({ page: 0, order: 'latest' }); return { hero: r.items.slice(0, 5), rows: [{ title: 'Recientes', items: r.items, href: '#/catalog?src=' + cfg.id }] }; },
      async search(q, page) { const n = safePage(page); if (cfg.continuationUrl) return listing('search', String(q || ''), n, cfg.searchUrl(q, 0)); const body = await html(cfg.searchUrl(q, n)); return { items: cfg.cards(body), hasMore: cfg.next ? cfg.next(body) : hasNext(body) }; },
      async browse(o) { o = Object.assign({}, o || {}, { page: safePage(o && o.page) }); if (cfg.continuationUrl && !o.genre) return listing('browse', '', o.page, cfg.browseUrl(Object.assign({}, o, { page: 0 }))); const body = await html(cfg.browseUrl(o)); return { items: cfg.cards(body), hasMore: cfg.next ? cfg.next(body) : hasNext(body) }; },
      async genres() { if (cfg.loadGenres) return cfg.loadGenres(); if (cfg.genresUrl) return cfg.parseGenres(await html(cfg.genresUrl)); return staticGenre(cfg.genres || []); },
      suggestGenres(q) { const raw = genericTagQuery(q); return raw ? [{ id: raw, name: raw, kind: 'tag' }] : []; },
      async detail(id) {
        const body = await html(cfg.detailUrl(id));
        const data = cfg.parseDetail ? cfg.parseDetail(id, body) : genericDetail(cfg.id, cfg.base, id, body, cfg.chapterSelector, cfg.readerSelector);
        if (data.manga) data.manga.src = cfg.id;
        (data.chapters || []).forEach((c) => { c.src = cfg.id; c.mangaId = String(id); });
        return data;
      },
      async pages(chapterId, mangaId) {
        if (cfg.parsePages) return cfg.parsePages(chapterId, mangaId);
        return genericPages(cfg.base, chapterId, cfg.readerSelector);
      }
    };
    return source;
  }

  /* nhentai API v2: solo rutas documentadas; no tiene búsqueda de título documentada. */
  const NH = 'https://nhentai.net', NHAPI = NH + '/api/v2';
  const NH_KEY = 'adult-provider.nhentai.api-key';
  const nhKey = () => String(API.store.get(NH_KEY, '') || '').trim();
  const nhAuth = () => {
    const key = nhKey();
    if (!key) throw new Error('nhentai exige tu API key oficial para consultar galerías. Configúrala en Proveedores adicionales; no se incluye ni solicita una clave en la app.');
    const auth = /^(Key|User)\s/i.test(key) ? key : 'Key ' + key;
    return { Authorization: auth, 'User-Agent': 'KawaiiManga/1.0.24 (+https://kawaiimanga.app)', Accept: 'application/json' };
  };
  let nhCdnPromise;
  async function nhCdn() { if (!nhCdnPromise) nhCdnPromise = json(NHAPI + '/cdn', { ttl: 60 * 60000 }).catch((e) => { nhCdnPromise = null; throw e; }); return nhCdnPromise; }
  function nhPath(server, path) {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    return String(server || '').replace(/\/$/, '') + '/' + String(path).replace(/^\/+/, '');
  }
  function nhNorm(g, thumbServer) {
    const images = g.images || {}, thumb = images.thumbnail || g.thumbnail || {};
    const coverPath = typeof thumb === 'string' ? thumb : (thumb.path || thumb.url || '');
    const cover = /^https?:\/\//i.test(coverPath) ? coverPath : nhPath(thumbServer, coverPath);
    return M({ src: 'nhentai', id: g.id, title: (g.title && (g.title.english || g.title.pretty || g.title.japanese)) || g.english_title || 'Galería ' + g.id,
      cover, type: 'Doujinshi', chapters: g.num_pages || (images.pages || []).length || 0, lang: '', genres: (g.tags || []).map((t) => t.name || '').filter(Boolean) });
  }
  async function nhPage(path, params, page) {
    const data = await json(NHAPI + path + qs(params), { headers: nhAuth(), ttl: 2 * 60000 });
    const results = Array.isArray(data) ? data : (Array.isArray(data.result) ? data.result : []);
    const cdn = await nhCdn(), server = (cdn.thumb_servers || [])[0] || '';
    const totalPages = Number(data.num_pages || 0);
    return { items: results.map((g) => nhNorm(g, server)), hasMore: totalPages > Number(page || 0) + 1, total: Number(data.total || 0) };
  }
  async function nhFindTag(value) {
    const raw = genericTagQuery(value), match = raw.match(/^([a-z]+):(.+)$/i), type = match ? match[1].toLowerCase() : '';
    const term = (match ? match[2] : raw).replace(/^"|"$/g, '').trim();
    if (!term) return null;
    const results = await json(NHAPI + '/tags/search', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: term, limit: 30 }), ttl: 10 * 60000 });
    const list = Array.isArray(results) ? results : (results.result || []);
    const lower = term.toLocaleLowerCase();
    return list.find((t) => (!type || String(t.type).toLowerCase() === type) && (String(t.slug || '').toLowerCase() === lower.replace(/\s+/g, '-') || String(t.name || '').toLowerCase() === lower)) || null;
  }
  async function nhTaggedPage(tag, page, order) {
    if (!tag || !Number(tag.id)) throw new Error('No se encontró una etiqueta oficial con ese nombre. Busca una etiqueta exacta en Géneros.');
    return nhPage('/galleries/tagged', { tag_id: tag.id, page: Number(page || 0) + 1, per_page: 100, sort: order === 'latest' ? 'date' : 'popular' }, page);
  }
  const nhentai = {
    id: 'nhentai', name: 'nhentai', tag: '+18 · API oficial', color: '#e7ae35', adult: true,
    capabilities: { searchTitle: false, sortOrders: ['popular', 'latest'], tagIndex: true, searchPagination: true, browsePagination: true, reader: true, pageReader: true, accessNote: 'API oficial; requiere API key. Búsqueda de título no documentada.' },
    configureKey: true,
    setApiKey(value) { if (value) API.store.set(NH_KEY, String(value).trim()); else API.store.del(NH_KEY); },
    hasApiKey() { return !!nhKey(); },
    async ping() { await json(NHAPI + '/tags/category?sort=popular&page=1&per_page=1', { ttl: 30000 }); return true; },
    async home() {
      const r = await nhPage('/galleries/popular', {}, 0);
      return { hero: r.items.slice(0, 5), rows: [{ title: 'Más populares', items: r.items, href: '#/catalog?src=nhentai' }] };
    },
    async search() { throw new Error('La API v2 oficial de nhentai no documenta búsqueda de galerías por texto; usa Géneros para buscar una etiqueta oficial exacta.'); },
    async browse(o) {
      const page = Number(o && o.page || 0), order = o && o.order || 'popular', raw = genericTagQuery(o && o.genre);
      if (raw) return nhTaggedPage(await nhFindTag(raw), page, order);
      const sort = order === 'latest' ? 'date' : 'popular';
      return nhPage('/galleries', { page: page + 1, per_page: 100, sort }, page);
    },
    async suggestGenres(q) {
      const raw = genericTagQuery(q); if (!raw) return [];
      const result = await json(NHAPI + '/tags/search', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: raw, limit: 30 }), ttl: 10 * 60000 });
      const list = Array.isArray(result) ? result : (result.result || []);
      return list.map((t) => ({ id: String(t.type || 'tag') + ':' + (t.slug || t.name), name: t.name, count: t.count, kind: t.type }));
    },
    async genres() {
      const categories = ['category', 'language'];
      const groups = await Promise.all(categories.map(async (type) => {
        const first = await json(NHAPI + '/tags/' + type + '?sort=popular&page=1&per_page=100', { ttl: 60 * 60000 });
        const pages = Math.max(1, Math.min(100, Number(first.num_pages || 1))), out = (first.result || []).slice();
        for (let page = 2; page <= pages; page++) {
          const next = await json(NHAPI + '/tags/' + type + '?sort=popular&page=' + page + '&per_page=100', { ttl: 60 * 60000 });
          out.push(...(next.result || []));
          await new Promise((resolve) => setTimeout(resolve, 120));
        }
        return out.map((t) => ({ id: t.type + ':' + t.slug, name: t.name, count: t.count, kind: t.type }));
      }));
      const seen = new Set();
      return groups.flat().filter((g) => { if (seen.has(g.id)) return false; seen.add(g.id); return true; }).sort((a, b) => (b.count || 0) - (a.count || 0));
    },
    async detail(id) {
      const g = await json(NHAPI + '/galleries/' + encodeURIComponent(id), { headers: nhAuth(), ttl: 10 * 60000 });
      const pages = Array.isArray(g.pages) ? g.pages : (g.images && Array.isArray(g.images.pages) ? g.images.pages : []);
      const cdn = await nhCdn(), thumb = (g.images && g.images.thumbnail) || g.thumbnail || {};
      const manga = nhNorm(g, (cdn.thumb_servers || [])[0]);
      if (thumb.path) manga.cover = nhPath((cdn.thumb_servers || [])[0], thumb.path);
      manga.desc = [g.num_pages ? g.num_pages + ' páginas' : '', g.num_favorites ? g.num_favorites + ' favoritos' : ''].filter(Boolean).join(' · ');
      manga.genres = (g.tags || []).map((t) => (t.type ? t.type + ': ' : '') + (t.name || '')).filter(Boolean);
      return { manga, chapters: pages.length ? [externalChapter(String(id), String(id), 'nhentai', 'Leer · ' + pages.length + ' páginas', pages.length)] : [] };
    },
    async pages(chapterId) {
      const g = await json(NHAPI + '/galleries/' + encodeURIComponent(chapterId), { headers: nhAuth(), ttl: 10 * 60000 });
      const cdn = await nhCdn(), servers = cdn.image_servers || [];
      const pages = Array.isArray(g.pages) ? g.pages : (g.images && Array.isArray(g.images.pages) ? g.images.pages : []);
      return pages.map((p) => nhPath(servers[0] || '', p.path || p.url || '')).filter(Boolean);
    }
  };

  /* E-Hentai: la búsqueda usa cursor next; la galería usa páginas de índice ?p=N. */
  const EH = 'https://e-hentai.org', ehCursors = new Map();
  function ehSearchUrl(q, page) {
    const query = String(q || ''), key = query + '|' + (page || 0), next = page ? ehCursors.get(key) : '';
    if (page && !next) throw new Error('E-Hentai pagina mediante cursor; carga primero la página anterior.');
    return EH + '/' + qs({ f_search: query, next: next || undefined });
  }
  function ehCards(markup) {
    const d = doc(markup), out = [], seen = new Set();
    d.querySelectorAll('a[href*="/g/"]').forEach((a) => {
      const href = a.getAttribute('href') || '', match = href.match(/\/g\/(\d+)\/([a-z0-9]+)/i); if (!match) return;
      const id = match[1] + '/' + match[2]; if (seen.has(id)) return;
      const box = a.closest('#gdt, .gl1t, .gl3t, .gl5t, .glthumb, .gldown, .glname');
      const img = a.querySelector('img') || (box && box.querySelector('img'));
      const title = txt(a) || (img && img.getAttribute('alt')) || (box && box.querySelector('.glname') && txt(box.querySelector('.glname')));
      if (!title) return;
      seen.add(id); out.push(M({ src: 'ehentai', id, title, cover: abs(EH, imageOf(img)), type: 'Galería' }));
    });
    return out;
  }
  function ehNext(markup, q, page) {
    const d = doc(markup);
    const a = d.querySelector('#dnext, a[rel="next"]') || Array.from(d.querySelectorAll('a')).find((x) => /^(next|›|»|→)$/i.test(txt(x)));
    const href = a && a.getAttribute('href'); if (!href) return false;
    let cursor = '';
    let nextUrl;
    try { nextUrl = new URL(abs(EH, href)); cursor = nextUrl.searchParams.get('next') || ''; } catch (_) { return false; }
    if (nextUrl.origin !== EH || !cursor) return false;
    const query = String(q || ''), current = safePage(page);
    if (!current) {
      for (const key of ehCursors.keys()) if (key.startsWith(query + '|')) ehCursors.delete(key);
    } else {
      for (const key of ehCursors.keys()) if (key.startsWith(query + '|') && Number(key.slice(key.lastIndexOf('|') + 1)) > current) ehCursors.delete(key);
    }
    setBounded(ehCursors, query + '|' + (current + 1), cursor, 300);
    return true;
  }
  async function ehQuery(q, page) { const n = safePage(page); const body = await html(ehSearchUrl(q, n)); return { items: ehCards(body), hasMore: ehNext(body, q, n) }; }
  function ehGalleryId(value) {
    const raw = String(value || ''), match = raw.match(/(?:\/g\/)?(\d+)\/([a-z0-9]+)\/?(?:$|[?#])/i);
    if (!match) throw new Error('El enlace de E-Hentai necesita el ID y token completos de la galería.');
    return match[1] + '/' + match[2];
  }
  function ehGalleryPageUrl(value, id) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' && parsed.origin === EH && parsed.pathname === '/g/' + id + '/' ? parsed : null;
    } catch (_) { return null; }
  }
  const ehentai = {
    id: 'ehentai', name: 'E-Hentai', tag: '+18 · acceso público', color: '#8cbb55', adult: true,
    capabilities: { searchTitle: true, tagIndex: false, searchPagination: true, browsePagination: true, reader: true, pageReader: true, accessNote: 'Acceso público variable; no se omiten desafíos ni CAPTCHA.' },
    async ping() { await html(EH + '/?f_search=test', { ttl: 30000 }); return true; },
    async home() { const r = await ehQuery('', 0); return { hero: r.items.slice(0, 5), rows: [{ title: 'Nuevas galerías', items: r.items, href: '#/catalog?src=ehentai' }] }; },
    async search(q, page) { return ehQuery(q, page); },
    async browse(o) { return ehQuery(o && o.genre ? genericTagQuery(o.genre).replace(/^category:/i, '') : '', o && o.page); },
    genres() { return staticGenre(['Doujinshi','Manga','Artist CG','Game CG','Image Set','Cosplay','Asian Porn','Non-H','Western','Misc']); },
    suggestGenres(q) { const raw = genericTagQuery(q); return raw ? [{ id: raw, name: raw, kind: 'tag' }] : []; },
    async detail(value) {
      const id = ehGalleryId(value), url = EH + '/g/' + id + '/', body = await html(url), d = doc(body), title = txt(d.querySelector('#gn, h1')) || id;
      const tags = Array.from(d.querySelectorAll('#taglist a, .gt, a[href^="/tag/"]')).map(txt).filter(Boolean);
      const count = countPages(body), meta = d.querySelector('meta[property="og:image"]'), image = d.querySelector('#gd1 img, #gleft img');
      const cover = (meta && meta.getAttribute('content')) || abs(EH, imageOf(image));
      const manga = M({ src: 'ehentai', id, title, cover, type: 'Galería', genres: Array.from(new Set(tags)), desc: count ? count + ' páginas' : '', chapters: count });
      return { manga, chapters: [externalChapter(id, id, 'ehentai', count ? 'Leer · ' + count + ' páginas' : 'Leer galería', count)] };
    },
    async pages(chapterId) {
      const id = ehGalleryId(chapterId), first = EH + '/g/' + id + '/';
      let gallery = await html(first), nextGallery = first;
      const pageUrls = [], visited = new Set();
      for (let i = 0; i < 500 && nextGallery; i++) {
        if (visited.has(nextGallery)) break;
        visited.add(nextGallery);
        const d = doc(gallery);
        d.querySelectorAll('#gdt a[href*="/s/"], a[href*="/s/"]').forEach((a) => {
          const u = abs(EH, a.getAttribute('href'));
          try { const parsed = new URL(u); if (parsed.origin === EH && /^\/s\/[a-z0-9]+\/[a-z0-9]+\/?$/i.test(parsed.pathname) && !pageUrls.includes(u)) pageUrls.push(u); } catch (_) {}
        });
        let current = 0;
        try { current = Number(new URL(nextGallery).searchParams.get('p') || 0); } catch (_) {}
        const ptt = d.querySelector('#gdt .ptt, .ptt');
        const links = Array.from((ptt || d).querySelectorAll('a[href]'));
        let next = d.querySelector('#gdt a[rel="next"], .ptt a[rel="next"], a#next');
        let nextUrl = next && abs(nextGallery, next.getAttribute('href'));
        let parsedNext = nextUrl && ehGalleryPageUrl(nextUrl, id);
        if (!parsedNext || Number(parsedNext.searchParams.get('p') || 0) <= current) {
          next = links.find((a) => { try { return Number(new URL(abs(nextGallery, a.getAttribute('href'))).searchParams.get('p') || 0) === current + 1; } catch (_) { return false; } });
          nextUrl = next && abs(nextGallery, next.getAttribute('href'));
          parsedNext = nextUrl && ehGalleryPageUrl(nextUrl, id);
        }
        if (!parsedNext) break;
        const nextPage = Number(parsedNext.searchParams.get('p') || 0);
        if (nextPage <= current || visited.has(nextUrl)) break;
        nextGallery = nextUrl;
        gallery = await html(nextGallery, { ttl: 60000 });
      }
      if (!pageUrls.length) {
        const direct = readerImage(gallery, first, '#img, img#img');
        if (direct) return [direct];
        throw new Error('E-Hentai no devolvió enlaces públicos de páginas para esta galería.');
      }
      const out = [];
      for (let i = 0; i < pageUrls.length; i++) {
        const pageHtml = await html(pageUrls[i], { ttl: 60 * 60000 }), image = readerImage(pageHtml, pageUrls[i], '#img, img#img');
        if (!image) throw new Error('E-Hentai no publicó la imagen de la página ' + (i + 1) + '.');
        out.push(image);
        if ((i + 1) % 5 === 0) await new Promise((resolve) => setTimeout(resolve, 1800));
      }
      return out;
    }
  };

  const imBase = 'https://imhentai.to', imDetailData = new Map();
  function imId(value) {
    const match = String(value || '').match(/(?:^g\/|\/g\/|^)(\d+)(?:\/|$)/i);
    if (!match) throw new Error('No se pudo identificar el número de galería de IMHentai.');
    return match[1];
  }
  function imParseDetail(id, markup) {
    const gid = imId(id), d = doc(markup), title = txt(d.querySelector('h1, .title, .gallery-title')) || 'Galería ' + gid;
    const tags = Array.from(d.querySelectorAll('a[href*="/tag/"],a[href*="/language/"],a[href*="/category/"]')).map(txt).filter(Boolean);
    const count = countPages(markup), urls = uniqueLinks(markup, imBase, 'a[href*="/g/' + gid + '/"]', new RegExp('^/g/' + gid + '/\\d+/?$', 'i'));
    if (!urls.length && count) for (let n = 1; n <= Math.min(count, 1000); n++) urls.push(imBase + '/g/' + gid + '/' + n + '/');
    setBounded(imDetailData, gid, { count, urls }, 40);
    const meta = d.querySelector('meta[property="og:image"]'), cover = (meta && meta.getAttribute('content')) || abs(imBase, imageOf(d.querySelector('img')));
    const manga = M({ src: 'imhentai', id: gid, title, cover, type: 'Galería', genres: Array.from(new Set(tags)), desc: count ? count + ' páginas' : '', chapters: count });
    return { manga, chapters: [externalChapter(gid, gid, 'imhentai', count ? 'Leer · ' + count + ' páginas' : 'Leer galería', count)] };
  }
  const imhentai = makeHtmlProvider({ id: 'imhentai', name: 'IMHentai', tag: '+18 · web', color: '#a45fe5', base: imBase,
    capabilities: { searchTitle: true, tagIndex: true, searchPagination: true, browsePagination: true, reader: true, pageReader: true, accessNote: 'Acceso web público sujeto a disponibilidad.' },
    pingPath: '/search?q=test', searchUrl: (q, p) => imBase + '/search' + qs({ q, page: p ? p + 1 : undefined }),
    browseUrl: (o) => {
      const g = genericTagQuery(o.genre), page = o.page ? o.page + 1 : undefined;
      if (!g) return imBase + '/search' + qs({ q: '', page });
      const tag = g.replace(/^tag\//i, '').replace(/^\//, '');
      return imBase + '/tag/' + encodeURIComponent(tag.replace(/\s+/g, '-')) + qs({ page });
    },
    cards: (h) => tagItems(h, imBase, 'a[href*="/g/"]', /\/g\/\d+\/?$/i, 'imhentai'),
    genresUrl: imBase + '/tags?page=1',
    parseGenres: (h) => { const d = doc(h), out = []; d.querySelectorAll('a[href*="/tag/"]').forEach((a) => { const name = txt(a), href = a.getAttribute('href') || ''; if (name && href && !out.some((x) => x.id === href)) out.push({ id: href.replace(/^\//, '').replace(/\/$/, ''), name }); }); return out; },
    suggestGenres: (q) => { const raw = genericTagQuery(q); return raw ? [{ id: 'tag/' + raw.toLowerCase().replace(/\s+/g, '-'), name: raw, kind: 'tag' }] : []; },
    detailUrl: (id) => imBase + '/g/' + imId(id) + '/', parseDetail: imParseDetail,
    parsePages: async (_chapterId, mangaId) => {
      const gid = imId(mangaId), record = imDetailData.get(gid), urls = record && record.urls.length ? record.urls : [imBase + '/g/' + gid + '/1/'];
      return readerImages(urls, 'img#image,img.reader-image,.reader img,.gallery-images img');
    } });

  const h2rBase = 'https://hentai2read.com', h2rReaderLinks = new Map();
  function h2rParseGenres(markup) {
    const d = doc(markup), out = [], seen = new Set();
    d.querySelectorAll('a[href*="/category/"],a[href*="/content/"]').forEach((a) => {
      const href = a.getAttribute('href') || '', name = txt(a); if (!href || !name) return;
      const id = href.replace(/^\//, '').replace(/\/$/, ''); if (!seen.has(id)) { seen.add(id); out.push({ id, name }); }
    });
    return out;
  }
  function h2rParseDetail(id, markup) {
    const d = doc(markup), title = txt(d.querySelector('h1, .title, .series-title')) || String(id).split('/').pop();
    const links = uniqueLinks(markup, h2rBase, 'a[href*="/reader/"]', /\/reader\//i);
    const key = String(id); setBounded(h2rReaderLinks, key, links, 80);
    const tags = Array.from(d.querySelectorAll('a[href*="/category/"],a[href*="/content/"],a[href*="/tag/"]')).map(txt).filter(Boolean);
    const count = countPages(markup), meta = d.querySelector('meta[property="og:image"]');
    const cover = (meta && meta.getAttribute('content')) || abs(h2rBase, imageOf(d.querySelector('img')));
    const chapters = links.map((url, i) => C({ src: 'hentai2read', id: url, mangaId: key, num: i + 1, label: 'Capítulo ' + (i + 1), pages: 0 }));
    return { manga: M({ src: 'hentai2read', id, title, cover, type: 'Galería', genres: Array.from(new Set(tags)), desc: count ? count + ' páginas' : '' }), chapters };
  }
  async function h2rPages(chapterId, mangaId) {
    let urls = h2rReaderLinks.get(String(mangaId)) || [];
    if (chapterId) {
      let selected;
      try { selected = new URL(String(chapterId), h2rBase); }
      catch (_) { throw new Error('El capítulo de Hentai2Read no es una URL válida.'); }
      if (selected.origin !== h2rBase || !/^\/[^?#]*\/reader\//i.test(selected.pathname)) throw new Error('El capítulo no pertenece al lector oficial de Hentai2Read.');
      const match = urls.find((url) => url === selected.href);
      if (!match) throw new Error('El capítulo ya no aparece en la ficha pública de Hentai2Read.');
      urls = [match];
    }
    if (!urls.length) throw new Error('La ficha pública de Hentai2Read no publicó un enlace lector válido.');
    const out = [];
    for (const start of urls) {
      let current = start; const visited = new Set();
      for (let i = 0; i < 1000 && current && !visited.has(current); i++) {
        visited.add(current);
        const body = await html(current, { ttl: 60000 }), image = readerImage(body, current, '#reader img,.reader img,img#page_image,img.page-image');
        if (!image) throw new Error('Hentai2Read no expuso una imagen de lectura en la respuesta pública.');
        if (!out.includes(image)) out.push(image);
        const d = doc(body), currentUrl = new URL(current), currentNo = Number((currentUrl.pathname.match(/page-(\d+)/i) || [])[1] || 0);
        const candidates = Array.from(d.querySelectorAll('a[href*="/page-"]')).map((a) => abs(current, a.getAttribute('href'))).filter((u) => {
          try { const parsed = new URL(u); return parsed.origin === h2rBase && parsed.pathname.replace(/page-\d+/i, 'page-') === currentUrl.pathname.replace(/page-\d+/i, 'page-'); } catch (_) { return false; }
        });
        current = candidates.find((u) => Number((new URL(u).pathname.match(/page-(\d+)/i) || [])[1] || 0) > currentNo) || '';
      }
    }
    if (!out.length) throw new Error('Hentai2Read no devolvió páginas legibles.');
    return out;
  }
  function h2rContinuation(markup, base) {
    const d = doc(markup);
    const a = d.querySelector('a[rel~="next"], .pagination a.next, .pagination .next a') || Array.from(d.querySelectorAll('a[href]')).find((x) => /^(next|next page|siguiente|siguiente página|›|»|→)$/i.test(txt(x)));
    if (!a) return '';
    const next = abs(base, a.getAttribute('href') || '');
    try { return new URL(next).origin === h2rBase ? next : ''; } catch (_) { return ''; }
  }
  const h2read = makeHtmlProvider({ id: 'hentai2read', name: 'Hentai2Read', tag: '+18 · web', color: '#d77662', base: h2rBase,
    capabilities: { searchTitle: true, tagIndex: true, searchPagination: true, browsePagination: true, reader: true, pageReader: true, accessNote: 'Acceso web público sujeto a disponibilidad; no se eluden challenges/login.' },
    pingPath: '/browse', searchUrl: (q) => h2rBase + '/search' + qs({ q }),
    continuationUrl: h2rContinuation,
    browseUrl: (o) => {
      const g = genericTagQuery(o.genre), page = Number(o.page || 0) + 1;
      if (!g) return h2rBase + '/browse';
      const path = g.replace(/^\//, '');
      if (/^(?:category|content)\//i.test(path)) return h2rBase + '/' + path.replace(/\/$/, '') + (page > 1 ? '/page-' + page : '');
      return h2rBase + '/search' + qs({ q: g });
    },
    cards: (h) => tagItems(h, h2rBase, 'a[href*="/doujinshi/"],a[href*="/original/"],a[href*="/imageset/"]', /\/(?:doujinshi|original|imageset)\//i, 'hentai2read'),
    genresUrl: h2rBase + '/browse', parseGenres: h2rParseGenres,
    detailUrl: (id) => {
      let parsed; try { parsed = new URL(String(id).startsWith('http') ? String(id) : '/' + String(id).replace(/^\//, ''), h2rBase); } catch (_) { throw new Error('Ficha Hentai2Read no válida.'); }
      if (parsed.origin !== h2rBase || !/^\/(?:doujinshi|original|imageset)\//i.test(parsed.pathname)) throw new Error('La ficha no pertenece a Hentai2Read.');
      return parsed.href;
    },
    parseDetail: h2rParseDetail, parsePages: h2rPages });

  const hnBase = 'https://hentainexus.com', hnReaderLinks = new Map();
  function hnParseGenres(markup) {
    const d = doc(markup), out = [], seen = new Set();
    d.querySelectorAll('a[href*="?q="],a[href*="&q="]').forEach((a) => {
      const href = abs(hnBase, a.getAttribute('href') || ''), name = txt(a); if (!href || !name) return;
      let query = ''; try { query = new URL(href).searchParams.get('q') || ''; } catch (_) {}
      if (!query || seen.has(query)) return;
      seen.add(query); out.push({ id: query, name });
    });
    return out;
  }
  async function hnLoadGenres() {
    const types = ['artist','author','circle','event','magazine','parody','publisher','tag'];
    const groups = await Promise.all(types.map(async (type) => hnParseGenres(await html(hnBase + '/explore/categories/' + type))));
    const out = [], seen = new Set();
    groups.flat().forEach((g) => { if (!seen.has(g.id)) { seen.add(g.id); out.push(g); } });
    return out;
  }
  function hnParseDetail(id, markup) {
    const d = doc(markup), galleryId = (String(id).match(/\d+/) || [])[0];
    if (!galleryId) throw new Error('La ficha de Hentai Nexus no contiene un ID numérico válido.');
    const title = txt(d.querySelector('h1, .title')) || 'Galería ' + galleryId;
    const links = uniqueLinks(markup, hnBase, 'a[href*="/read/' + galleryId + '"]', new RegExp('/read/' + galleryId + '(?:/|$)'));
    setBounded(hnReaderLinks, String(id), links, 80);
    const tags = Array.from(d.querySelectorAll('a[href*="?q="],a[href*="&q="]')).map(txt).filter(Boolean);
    const meta = d.querySelector('meta[property="og:image"]'), cover = (meta && meta.getAttribute('content')) || abs(hnBase, imageOf(d.querySelector('img')));
    const description = txt(d.querySelector('.description, .synopsis, [class*="description"]'));
    return { manga: M({ src: 'hentainexus', id, title, cover, type: 'Galería', genres: Array.from(new Set(tags)), desc: description }),
      chapters: [externalChapter(String(id), String(id), 'hentainexus', links.length ? 'Leer · ' + links.length + ' páginas' : 'Lectura no disponible', links.length)] };
  }
  async function hnPages(_chapterId, mangaId) {
    const urls = hnReaderLinks.get(String(mangaId)) || [];
    if (!urls.length) throw new Error('Hentai Nexus no publicó enlaces de página en la ficha; no se intentará obtener imágenes por otra vía.');
    return readerImages(urls, '#reader img,.reader img,img#page-image,img.page-image');
  }
  const hentainexus = makeHtmlProvider({ id: 'hentainexus', name: 'Hentai Nexus', tag: '+18 · web', color: '#65b6ad', base: hnBase,
    capabilities: { searchTitle: true, tagIndex: true, searchPagination: true, browsePagination: true, reader: true, pageReader: true, accessNote: 'Acceso web variable; no se omiten challenges.' },
    pingPath: '/page/search', searchUrl: (q, p) => hnBase + (p ? '/page/' + (p + 1) : '/') + qs({ q }),
    browseUrl: (o) => {
      const g = genericTagQuery(o.genre), page = Number(o.page || 0) + 1;
      if (g) return hnBase + (page > 1 ? '/page/' + page : '/') + qs({ q: g.includes(':') ? g : 'tag:' + g });
      return hnBase + (page > 1 ? '/page/' + page : '/') + qs({ q: '' });
    },
    cards: (h) => tagItems(h, hnBase, 'a[href*="/view/"],a[href*="/gallery/"]', /\/(?:view|gallery)\/\d+/i, 'hentainexus'),
    loadGenres: hnLoadGenres, parseGenres: hnParseGenres,
    next: (h) => hasNext(h) || /(?:\/page\/\d+\?[^"']*q=|href=["'][^"']*\/page\/\d+)/i.test(h),
    detailUrl: (id) => {
      let parsed; try { parsed = new URL(String(id).startsWith('http') ? String(id) : '/' + String(id).replace(/^\//, ''), hnBase); } catch (_) { throw new Error('Ficha Hentai Nexus no válida.'); }
      if (parsed.origin !== hnBase || !/^\/(?:view|gallery)\/\d+\/?$/i.test(parsed.pathname)) throw new Error('La ficha no pertenece a Hentai Nexus.');
      return parsed.href;
    },
    parseDetail: hnParseDetail, parsePages: hnPages });

  const heBase = 'https://hentaiera.com', heReaderData = new Map();
  function heId(value) {
    const match = String(value || '').match(/(?:^gallery\/|\/gallery\/|^)(\d+)(?:\/|$)/i);
    if (!match) throw new Error('No se pudo identificar el ID numérico de HentaiEra.');
    return match[1];
  }
  function heParseDetail(id, markup) {
    const gid = heId(id), d = doc(markup), title = txt(d.querySelector('h1, .title, .gallery-title')) || 'Galería ' + gid;
    const urls = uniqueLinks(markup, heBase, 'a[href*="/view/' + gid + '/"]', new RegExp('/view/' + gid + '/\\d+'));
    let count = countPages(markup); if (!count) count = urls.length;
    if (!urls.length && count) for (let n = 1; n <= Math.min(count, 1000); n++) urls.push(heBase + '/view/' + gid + '/' + n + '/');
    setBounded(heReaderData, gid, { count, urls }, 80);
    const tags = Array.from(d.querySelectorAll('a[href*="/tag/"],a[href*="/category/"]')).map(txt).filter(Boolean);
    const meta = d.querySelector('meta[property="og:image"]'), cover = (meta && meta.getAttribute('content')) || abs(heBase, imageOf(d.querySelector('img')));
    return { manga: M({ src: 'hentaiera', id: gid, title, cover, type: 'Galería', genres: Array.from(new Set(tags)), desc: count ? count + ' páginas' : '' }),
      chapters: [externalChapter(gid, gid, 'hentaiera', count ? 'Leer · ' + count + ' páginas' : 'Leer galería', count)] };
  }
  async function heParsePages(_chapterId, mangaId) {
    const gid = heId(mangaId), data = heReaderData.get(gid), urls = data && data.urls.length ? data.urls : [heBase + '/view/' + gid + '/1/'];
    return readerImages(urls, '.reader img,#reader img,img.page-image');
  }
  const hentaiera = makeHtmlProvider({ id: 'hentaiera', name: 'HentaiEra', tag: '+18 · acceso variable', color: '#ca628e', base: heBase,
    capabilities: { searchTitle: true, tagIndex: true, searchPagination: true, browsePagination: true, reader: true, pageReader: true, accessNote: 'Acceso variable; CAPTCHA/login/challenges no se omiten.' },
    pingPath: '/?s=test', searchUrl: (q, p) => heBase + '/' + qs({ s: q, page: p ? p + 1 : undefined }),
    browseUrl: (o) => {
      const g = genericTagQuery(o.genre), page = Number(o.page || 0) + 1;
      if (!g) return heBase + '/' + qs({ s: '', page: page });
      if (/^(?:tag|category|tags|categories)\//i.test(g)) return abs(heBase, '/' + g.replace(/^\//, '')) + qs({ page });
      return heBase + '/' + qs({ s: g, page });
    },
    cards: (h) => tagItems(h, heBase, 'a[href*="/gallery/"],a[href*="/galleries/"],a[href*="/hentai/"],a[href*="/doujinshi/"]', /\/(?:gallery|galleries|hentai|doujinshi)\//i, 'hentaiera'),
    genresUrl: heBase + '/tags/?page=1',
    parseGenres: (h) => { const d = doc(h), out = [], seen = new Set(); d.querySelectorAll('a[href*="/tag/"],a[href*="/category/"]').forEach((a) => { const name = txt(a), href = a.getAttribute('href') || '', id = href.replace(/^\//, '').replace(/\/$/, ''); if (name && id && !seen.has(id)) { seen.add(id); out.push({ id, name }); } }); return out; },
    suggestGenres: (q) => { const raw = genericTagQuery(q); return raw ? [{ id: 'tag/' + raw.toLowerCase().replace(/\s+/g, '-'), name: raw, kind: 'tag' }] : []; },
    detailUrl: (id) => heBase + '/gallery/' + heId(id) + '/', parseDetail: heParseDetail, parsePages: heParsePages });

  [nhentai, ehentai, hentaiera, imhentai, h2read, hentainexus].forEach((source) => API.registerSource(source));
})(window);
