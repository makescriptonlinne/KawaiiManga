/* KawaiiManga · MangaUpdates: descubrimiento y metadatos, no lector de capítulos. */
(function (global) {
  'use strict';
  const API = global.API;
  if (!API || typeof API.registerSource !== 'function') return;

  const ROOT = 'https://api.mangaupdates.com/v1';
  const PAGE_SIZE = 24;
  const APP_UA = 'KawaiiManga/1.0 (MangaUpdates metadata client)';
  const ADULT_TERMS = /^(adult|adults|hentai|erotica|erotic|pornographic|porn|explicit)$/i;

  function text(value) {
    return String(value == null ? '' : value).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
  }
  function cleanGenres(genres) {
    return (Array.isArray(genres) ? genres : []).map((g) => text(typeof g === 'string' ? g : g && (g.genre || g.name || g.title)))
      .filter((g) => g && !ADULT_TERMS.test(g));
  }
  function isAdultRecord(record) {
    return (Array.isArray(record && record.genres) ? record.genres : []).some((g) => ADULT_TERMS.test(text(typeof g === 'string' ? g : g && (g.genre || g.name || g.title)))) ||
      ADULT_TERMS.test(text(record && record.type));
  }
  function normalize(record) {
    const image = record && record.image && record.image.url || {};
    const mapped = API.models.manga({
      src: 'mangaupdates', id: String(record.series_id || record.id || ''),
      title: text(record.title) || 'Sin título',
      cover: image.thumb || image.original || '',
      type: text(record.type), year: record.year || '',
      genres: cleanGenres(record.genres), desc: text(record.description),
      rating: record.bayesian_rating == null ? null : Number(record.bayesian_rating).toFixed(1),
      updated: record.last_updated || '', lang: 'multi'
    });
    let externalUrl = 'https://www.mangaupdates.com/series/' + encodeURIComponent(mapped.id);
    try { const link = new URL(record.url || externalUrl); if (link.protocol === 'https:' && /(^|\.)mangaupdates\.com$/i.test(link.hostname)) externalUrl = link.href; } catch (_) {}
    mapped.externalUrl = externalUrl;
    mapped.alternates = [];
    return mapped;
  }
  async function request(path, method, body, ttl) {
    const res = await API.net.request(ROOT + path, {
      method: method || 'GET',
      headers: { 'User-Agent': APP_UA, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body == null ? '' : JSON.stringify(body), ttl: ttl || 5 * 60 * 1000
    });
    try { return JSON.parse(res.body); }
    catch (_) { throw new Error('MangaUpdates devolvió JSON inválido'); }
  }

  let queue = Promise.resolve();
  let lastStarted = 0;
  function searchRequest(body) {
    const scheduled = queue.then(async () => {
      const wait = Math.max(0, 550 - (Date.now() - lastStarted));
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      lastStarted = Date.now();
    });
    queue = scheduled.catch(() => {});
    return scheduled.then(async () => {
      try { return await request('/series/search', 'POST', body, 4 * 60 * 1000); }
      catch (error) {
        if (error && (error.status === 429 || error.status === 503)) await new Promise((resolve) => setTimeout(resolve, 1200));
        throw error;
      }
    });
  }
  function unpack(payload) {
    const rows = Array.isArray(payload && payload.results) ? payload.results : [];
    return {
      items: rows.map((row) => row && row.record).filter((r) => r && r.series_id && !isAdultRecord(r)).map(normalize),
      hasMore: Number(payload && payload.page || 1) * Number(payload && payload.per_page || PAGE_SIZE) < Number(payload && payload.total_hits || 0)
    };
  }
  async function find(o) {
    o = o || {};
    const body = { search: String(o.query || 'a').slice(0, 120), page: Math.max(1, Number(o.page || 0) + 1), perpage: PAGE_SIZE };
    if (o.genre) body.genre = [String(o.genre).slice(0, 80)];
    const typeMap = { manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', doujinshi: 'Doujinshi', oel: 'OEL' };
    if (o.type && o.type !== 'todos' && typeMap[String(o.type).toLowerCase()]) body.type = [typeMap[String(o.type).toLowerCase()]];
    return unpack(await searchRequest(body));
  }

  const source = {
    id: 'mangaupdates', name: 'MangaUpdates', tag: 'Metadatos', color: '#8c7dff', metaOnly: true,
    capabilities: { searchPagination: true, browsePagination: true, genreIndex: true, tagSearch: false, reader: false, pageReader: false, metaOnly: true },
    async ping() { await request('/genres', 'GET', null, 60 * 60 * 1000); return true; },
    async home() {
      return { hero: [], rows: [{ title: 'Busca metadatos en MangaUpdates', items: [], href: '#/catalog?src=mangaupdates' }] };
    },
    async browse(options) { return find({ page: options && options.page, genre: options && options.genre, type: options && options.type }); },
    async search(query, page) { return find({ query, page }); },
    async detail(id) {
      const record = await request('/series/' + encodeURIComponent(id), 'GET', null, 15 * 60 * 1000);
      if (isAdultRecord(record)) throw new Error('La ficha se omitió porque está clasificada con metadatos +18.');
      const item = normalize(record);
      item.alternates = (Array.isArray(record.associated) ? record.associated : [])
        .map((x) => text(typeof x === 'string' ? x : x && (x.title || x.name))).filter((x) => x && x !== item.title).slice(0, 30);
      item.titleAlternates = item.alternates;
      return { manga: item, chapters: [] };
    },
    async pages() { return []; },
    async genres() {
      const response = await request('/genres', 'GET', null, 60 * 60 * 1000);
      const rows = Array.isArray(response) ? response : (response && (response.results || response.genres)) || [];
      return rows.map((g) => {
        const name = text(typeof g === 'string' ? g : g && (g.genre || g.name || g.title));
        return name && !ADULT_TERMS.test(name) ? { id: name, name } : null;
      }).filter(Boolean);
    }
  };
  API.registerSource(source);
})(window);
