/* =========================================================
   LeerManhwas · fuente opcional +18 para KawaiiManga
   Extrae el catálogo HTML oficial y mantiene la fuente fuera
   de la búsqueda combinada mediante adult: true.
   ========================================================= */
(function (global) {
  'use strict';

  const API = global.API;
  if (!API || !API.registerSource || !API.net || !API.models) return;

  const SRC = 'leermanhwas';
  const BASE = 'https://leermanhwas.com';
  const PAGE_SIZE = 20;
  const HTML_HEADERS = { Referer: BASE + '/', Accept: 'text/html,application/xhtml+xml' };
  const GENRES = [
    ['Acción', 'accion'], ['Aventura', 'aventura'], ['Artes marciales', 'artes-marciales'],
    ['Boys Love', 'boys-love'], ['Ciencia ficción', 'ciencia-ficcion'], ['Comedia', 'comedia'],
    ['Deportes', 'deportes'], ['Drama', 'drama'], ['Ecchi', 'ecchi'],
    ['Fantasía', 'fantasia'], ['Girls Love', 'girls-love'], ['Harem', 'harem'],
    ['Horror', 'horror'], ['Histórico', 'historico'], ['Isekai', 'isekai'],
    ['Josei', 'josei'], ['Misterio', 'misterio'], ['Psicológico', 'psicologico'],
    ['Reencarnación', 'reencarnacion'], ['Regresión', 'regresion'], ['Romance', 'romance'],
    ['Seinen', 'seinen'], ['Shoujo', 'shoujo'], ['Shounen', 'shounen'],
    ['Slice of Life', 'slice-of-life'], ['Sobrenatural', 'sobrenatural'], ['Supervivencia', 'supervivencia'],
    ['Terror', 'terror'], ['Thriller', 'thriller'], ['Transmigración', 'transmigracion'],
    ['Tragedia', 'tragedia'], ['Venganza', 'venganza'], ['Yaoi', 'yaoi'], ['Yuri', 'yuri']
  ].map(([name, id]) => ({ name, id }));

  let genrePromise = null;
  let freshRequestSequence = 0;
  const pageFallbacks = new Map();
  const MAX_FALLBACK_CHAPTERS = 24;

  function doc(html) { return new DOMParser().parseFromString(html, 'text/html'); }
  function absolute(href) {
    try { return new URL(href, BASE + '/').toString(); } catch (_) { return ''; }
  }
  function text(node) { return node ? String(node.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function attr(node, names) {
    for (const name of names) {
      const value = node && node.getAttribute(name);
      if (value && value.trim()) return value.trim();
    }
    return '';
  }
  function slugFromMangaUrl(href) {
    const match = String(href || '').match(/^\/?manhwa\/([^/?#]+)\/?(?:[?#].*)?$/i);
    return match ? decodeURIComponent(match[1]) : '';
  }
  function mangaFromCard(card) {
    const link = card.querySelector('a[href^="/manhwa/"]');
    const id = link && slugFromMangaUrl(link.getAttribute('href'));
    if (!id) return null;
    const titleEl = card.querySelector('.mm-name h3, h3.title-smaller, .title-smaller, .mm-name a');
    const img = card.querySelector('img.img-latest, img');
    const title = text(titleEl) || attr(img, ['alt', 'title']) || text(link);
    if (!title) return null;
    const ratingEl = card.querySelector('.avgrate');
    const rating = ratingEl ? Number(text(ratingEl)) : null;
    return API.models.manga({
      src: SRC, id, title,
      cover: absolute(attr(img, ['data-src', 'data-lazy-src', 'src', 'data-original'])),
      type: 'Manhwa', lang: 'es',
      rating: Number.isFinite(rating) ? rating : null,
      updated: text(card.querySelector('.ct-update'))
    });
  }
  function cards(html) {
    const d = doc(html);
    const seen = new Set();
    const items = [];
    d.querySelectorAll('.latest-list .latest-item, .latest-item').forEach((card) => {
      const item = mangaFromCard(card);
      if (item && !seen.has(item.id)) { seen.add(item.id); items.push(item); }
    });
    return { doc: d, items };
  }
  function isListingDocument(d) {
    return !!d.querySelector('.latest-item, #pagination, form[action*="/search/"]');
  }
  function requireListingDocument(d) {
    if (!isListingDocument(d)) throw new Error('LeerManhwas devolvió HTML inesperado; no se interpretó como una búsqueda vacía.');
  }
  async function getListing(url, ttl) {
    let parsed = cards(await getPage(url, ttl));
    if (!isListingDocument(parsed.doc)) parsed = cards(await getPage(url, ttl, true));
    requireListingDocument(parsed.doc);
    return parsed;
  }
  async function getValidatedDocument(url, ttl, validator, message) {
    let parsed = doc(await getPage(url, ttl));
    if (!validator(parsed)) parsed = doc(await getPage(url, ttl, true));
    if (!validator(parsed)) throw new Error(message);
    return parsed;
  }
  function transientError(error) {
    const status = Number(error && error.status);
    return !status || status === 408 || status === 425 || status === 429 || status >= 500;
  }
  function validatedChapterUrl(chapterId) {
    let parsed;
    try { parsed = new URL(String(chapterId || ''), BASE + '/'); }
    catch (_) { throw new Error('Identificador de capítulo de LeerManhwas no válido'); }
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'leermanhwas.com' ||
        !/^\/manhwa\/[^/]+\/cap[ií]tulo-[^/]+\/?$/i.test(parsed.pathname)) {
      throw new Error('La ruta del capítulo no pertenece a LeerManhwas');
    }
    parsed.hash = '';
    return parsed.toString();
  }
  function pageExists(d, page) {
    const wanted = Number(page) + 1;
    const pagination = d.querySelector('#pagination, .pagination, nav[aria-label*="pagination" i]') || d;
    const enabled = (a) => !!a && !a.classList.contains('disabled') && a.getAttribute('aria-disabled') !== 'true' &&
      !(a.parentElement && a.parentElement.classList.contains('disabled'));
    const next = pagination.querySelector('a[rel="next"], a.next, .next a');
    if (enabled(next)) return true;
    const pageLink = pagination.querySelector('#pagination a[data-page="' + wanted + '"], a[data-page="' + wanted + '"]');
    if (enabled(pageLink)) return true;
    for (const a of pagination.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      const pathMatch = href.match(/\/page\/(\d+)(?:\/|$)/i) || href.match(/[?&]page=(\d+)/i);
      if (pathMatch && Number(pathMatch[1]) > Number(page) + 1) return true;
      if (/^(»|›|next|siguiente)$/i.test(text(a)) && enabled(a)) return true;
    }
    return false;
  }
  async function getPage(url, ttl, freshRetry) {
    const requestUrl = freshRetry ? url + '#km-retry-' + (++freshRequestSequence) : url;
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await API.net.getText(requestUrl, { headers: HTML_HEADERS, ttl: ttl || 3 * 60000 });
      } catch (error) {
        lastError = error;
        if (attempt === 0 && transientError(error)) await new Promise((resolve) => setTimeout(resolve, 180));
        else break;
      }
    }
    throw lastError;
  }
  function pageUrl(page) { return BASE + '/page/' + (Number(page) + 1) + '/'; }
  function orderFor(value) {
    return ['latest', 'alphabet', 'rating', 'views'].indexOf(String(value || '')) >= 0 ? String(value) : '';
  }
  function withOrder(url, order) {
    const value = orderFor(order);
    return value ? url + (url.indexOf('?') >= 0 ? '&' : '?') + 'order=' + encodeURIComponent(value) : url;
  }
  function genreUrl(id, page, order) {
    const slug = encodeURIComponent(String(id || '').trim().toLowerCase());
    const base = BASE + '/genero/' + slug + '/' + (Number(page) > 0 ? 'page/' + (Number(page) + 1) + '/' : '');
    return withOrder(base, order);
  }
  function categoryIdFromUrl(href) {
    const match = String(href || '').match(/\/genero\/([^/?#]+)\//i);
    return match ? decodeURIComponent(match[1]) : '';
  }
  function labelValue(d, wanted) {
    const target = String(wanted || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const heading of d.querySelectorAll('.main-info-list h5, .main-info h5')) {
      const label = text(heading).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/:$/, '');
      if (label !== target) continue;
      const holder = heading.parentElement;
      const value = holder && (holder.querySelector('div') || holder.querySelector('span') || holder);
      return value || holder;
    }
    return null;
  }
  function getLabelText(d, label) { return text(labelValue(d, label)); }
  function parseNumber(value) {
    const match = String(value || '').replace(',', '.').match(/\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : 0;
  }
  function parsedDate(value) {
    const date = Date.parse(value || '');
    return Number.isFinite(date) ? date : 0;
  }

  const provider = {
    id: SRC,
    name: 'LeerManhwas',
    tag: 'ES · +18',
    color: '#c56b86',
    adult: true,

    async ping() {
      let html = await getPage(BASE + '/', 30000);
      if (!/<(?:div|section)[^>]+class=["'][^"']*latest-(?:list|item)/i.test(html)) html = await getPage(BASE + '/', 30000, true);
      if (!/<(?:div|section)[^>]+class=["'][^"']*latest-(?:list|item)/i.test(html)) throw new Error('No se reconoce el catálogo de LeerManhwas');
      return true;
    },

    async home() {
      const parsed = await getListing(BASE + '/', 2 * 60000);
      if (!parsed.items.length) throw new Error('El catálogo de LeerManhwas no devolvió títulos');
      return {
        hero: parsed.items.slice(0, 5),
        rows: [
          { title: 'Actualizados recientemente', items: parsed.items.slice(0, 16), href: '#/catalog?src=' + SRC + '&order=latest' },
          { title: 'Explorar LeerManhwas', items: parsed.items.slice(0, 16), href: '#/catalog?src=' + SRC }
        ]
      };
    },

    async browse(options) {
      const o = options || {};
      const page = Math.max(0, Number(o.page) || 0);
      const url = o.genre
        ? genreUrl(o.genre, page, o.order)
        : withOrder(pageUrl(page), o.order);
      const parsed = await getListing(url);
      return { items: parsed.items, hasMore: parsed.items.length > 0 && pageExists(parsed.doc, page) };
    },

    async search(query, page) {
      const q = String(query || '').trim();
      if (!q) return { items: [], hasMore: false };
      const p = Math.max(0, Number(page) || 0);
      const makeUrl = (term) => BASE + '/search/?s=' + encodeURIComponent(term) + (p > 0 ? '&page=' + (p + 1) : '');
      let parsed = await getListing(makeUrl(q), 2 * 60000);
      // Un segundo intento acotado solo en la primera página ayuda con tildes
      // y espacios, sin duplicar peticiones cuando la búsqueda ya dio resultados.
      if (!parsed.items.length && p === 0) {
        const normalized = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
        if (normalized && normalized.toLowerCase() !== q.toLowerCase()) {
          parsed = await getListing(makeUrl(normalized), 2 * 60000);
        }
      }
      return { items: parsed.items, hasMore: parsed.items.length > 0 && pageExists(parsed.doc, p) };
    },

    async detail(id) {
      const slug = String(id || '').trim().replace(/^\/+|\/+$/g, '');
      if (!slug || /[?#]/.test(slug)) throw new Error('Identificador de LeerManhwas no válido');
      const d = await getValidatedDocument(BASE + '/manhwa/' + encodeURIComponent(slug) + '/', 4 * 60000,
        (page) => !!page.querySelector('h1.main-info-title, .main-info, ul.chapter-list'),
        'LeerManhwas devolvió una ficha inesperada; vuelve a intentarlo.');
      const title = text(d.querySelector('h1.main-info-title, h1')) || slug.replace(/-/g, ' ');
      const coverNode = d.querySelector('img.img-cover, .main-info img');
      const cover = absolute(attr(coverNode, ['data-src', 'data-lazy-src', 'src', 'data-original']));
      const genres = [];
      const genreHolder = labelValue(d, 'Géneros') || labelValue(d, 'Generos');
      if (genreHolder) genreHolder.querySelectorAll('a[href*="/genero/"]').forEach((a) => {
        const name = text(a);
        if (name && !genres.some((x) => x.toLowerCase() === name.toLowerCase())) genres.push(name);
      });
      const chapters = [];
      d.querySelectorAll('ul.chapter-list a.leermos, ul.chapter-list a[href*="/capitulo-"], .chapter-list a[href*="/capitulo-"]').forEach((a) => {
        const href = absolute(a.getAttribute('href'));
        const idMatch = href.match(/\/manhwa\/([^/]+\/[^/]*capitulo-[^/]+)\/?(?:[?#].*)?$/i);
        if (!idMatch) return;
        const chapterUrl = '/manhwa/' + idMatch[1] + '/';
        const label = text(a.querySelector('.chapter-name')) || text(a) || attr(a, ['title']);
        const numberMatch = label.match(/(?:cap[ií]tulo|chapter)\s*([\d]+(?:[.,-][\d]+)*)/i) || label.match(/([\d]+(?:[.,-][\d]+)*)/);
        const num = numberMatch ? Number(numberMatch[1].replace(',', '.').replace(/-(?=\d)/g, '.')) : 0;
        if (chapters.some((chapter) => chapter.id === chapterUrl)) return;
        const dateText = text(a.querySelector('.ct-update'));
        chapters.push(API.models.chapter({
          src: SRC, id: chapterUrl, mangaId: slug, num,
          label: label || ('Cap. ' + (num || '?')),
          date: parsedDate(dateText), lang: 'es'
        }));
      });
      chapters.sort((a, b) => a.num - b.num || a.id.localeCompare(b.id, 'es', { numeric: true }));
      const author = getLabelText(d, 'Autores') || getLabelText(d, 'Autor');
      const artist = getLabelText(d, 'Artistas') || getLabelText(d, 'Artista');
      const status = getLabelText(d, 'Estado');
      const synopsisNode = d.querySelector('.short-desc-content, .icontainer .description, .icontainer .synopsis, .synopsis, .description, #description');
      const synopsis = text(synopsisNode) || (() => {
        for (const heading of d.querySelectorAll('h1,h2,h3,h4,h5')) {
          if (!/sin[oó]psis|descripci[oó]n/i.test(text(heading))) continue;
          const next = heading.nextElementSibling;
          if (next) return text(next);
        }
        return '';
      })();
      const aliasHolder = labelValue(d, 'También conocido como') || labelValue(d, 'Titulo alternativo') || labelValue(d, 'Título alternativo');
      const aliasText = text(aliasHolder) || text(d.querySelector('.main-info-list li h4'));
      const aliases = aliasText ? aliasText.split(/[,;|/\n]+/).map((x) => x.trim()).filter(Boolean) : [];
      const ratingText = text(d.querySelector('.avgrate')) || (d.querySelector('[data-rating]') && d.querySelector('[data-rating]').getAttribute('data-rating')) || '';
      const manga = API.models.manga({
          src: SRC, id: slug, title, cover, type: getLabelText(d, 'Tipo') || 'Manhwa',
          status: status || '', genres, desc: synopsis,
          rating: parseNumber(ratingText) || null,
          chapters: chapters.length, lang: 'es',
          updated: getLabelText(d, 'Última actualización') || ''
        });
      manga.author = author || '';
      manga.artist = artist || '';
      manga.titleAlternates = aliases.filter((x) => x.toLowerCase() !== title.toLowerCase());
      return { manga, chapters };
    },

    async pages(chapterId) {
      const url = validatedChapterUrl(chapterId);
      const d = await getValidatedDocument(url, 60000,
        (page) => !!page.querySelector('.reading-content, .reading-img'),
        'LeerManhwas devolvió una página de lector inesperada; no se asumió que el capítulo estuviera vacío.');
      const seen = new Set();
      const entries = [];
      function normalizeCandidate(raw) {
        const candidate = String(raw || '').trim().split(/\s+/)[0];
        if (!candidate || /^(?:data:|blob:|javascript:)/i.test(candidate)) return '';
        let parsed;
        try { parsed = new URL(candidate, BASE + '/'); } catch (_) { return ''; }
        const host = parsed.hostname.toLowerCase();
        if (parsed.protocol !== 'https:' || !/^cdn\d*\.leermanhwas\.com$/i.test(host) || !/^\/online\//i.test(parsed.pathname)) return '';
        if (!/\.(?:jpe?g|png|webp|gif)$/i.test(parsed.pathname)) return '';
        return parsed.toString();
      }
      function pageSequence(image, candidates) {
        const altMatch = String(image.getAttribute('alt') || '').match(/(?:page|p[aá]gina)\s*[-#:]?\s*(\d+)/i);
        const fileMatch = (candidates[0] || '').match(/(?:^|\/)(?:page[-_ ]?)?0*(\d+)(?:[-_][^/?#]*)?\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i);
        return altMatch ? Number(altMatch[1]) : (fileMatch ? Number(fileMatch[1]) : 0);
      }
      d.querySelectorAll('.reading-content img, .reading-img img, img').forEach((image) => {
        const candidates = [];
        ['data-src', 'data-lazy-src', 'data-original', 'data-lazy', 'src'].forEach((name) => {
          const resolved = normalizeCandidate(image.getAttribute(name));
          if (resolved && !candidates.includes(resolved)) candidates.push(resolved);
        });
        ['data-srcset', 'data-lazy-srcset', 'srcset'].forEach((name) => {
          const srcset = image.getAttribute(name) || '';
          const variants = srcset.split(',').map((part) => {
            const bits = part.trim().split(/\s+/);
            const width = Number((bits[1] || '').replace(/w$/i, '')) || 0;
            const density = parseFloat((bits[1] || '').replace(/x$/i, '')) || 0;
            return { url: normalizeCandidate(bits[0]), score: width || density };
          }).sort((a, b) => b.score - a.score);
          variants.forEach((variant) => { if (variant.url && !candidates.includes(variant.url)) candidates.push(variant.url); });
        });
        if (!candidates.length || seen.has(candidates[0])) return;
        seen.add(candidates[0]);
        entries.push({ url: candidates[0], alternates: candidates.slice(1), sequence: pageSequence(image, candidates), sourceOrder: entries.length });
      });
      entries.sort((a, b) => {
        if (a.sequence && b.sequence && a.sequence !== b.sequence) return a.sequence - b.sequence;
        if (a.sequence && !b.sequence) return -1;
        if (!a.sequence && b.sequence) return 1;
        return a.sourceOrder - b.sourceOrder;
      });
      const sorted = entries;
      const alternatives = sorted.map((entry) => entry.alternates);
      pageFallbacks.delete(url);
      pageFallbacks.set(url, alternatives);
      while (pageFallbacks.size > MAX_FALLBACK_CHAPTERS) pageFallbacks.delete(pageFallbacks.keys().next().value);
      return sorted.map((entry) => entry.url);
    },

    async pageFallback(chapterId, pageIndex) {
      const url = validatedChapterUrl(chapterId);
      const alternatives = pageFallbacks.get(url);
      const index = Number(pageIndex);
      return alternatives && Number.isInteger(index) && index >= 0 && index < alternatives.length
        ? (alternatives[index][0] || '') : '';
    },

    async genres() {
      if (!genrePromise) {
        genrePromise = (async () => {
          const found = new Map(GENRES.map((item) => [item.id, item]));
          // La taxonomía visible en las fichas se añade a los géneros conocidos,
          // para mantener la lista al día aunque el sitio incorpore categorías.
          try {
            const listing = cards(await getPage(BASE + '/page/1/', 30 * 60000));
            const ids = listing.items.slice(0, 10).map((item) => item.id);
            let cursor = 0;
            const worker = async () => {
              while (cursor < ids.length) {
                const id = ids[cursor++];
                try {
                  const d = doc(await getPage(BASE + '/manhwa/' + encodeURIComponent(id) + '/', 30 * 60000));
                  const holder = labelValue(d, 'Géneros') || labelValue(d, 'Generos');
                  if (!holder) continue;
                  holder.querySelectorAll('a[href*="/genero/"]').forEach((a) => {
                    const id = categoryIdFromUrl(a.getAttribute('href'));
                    const name = text(a);
                    if (id && name && !found.has(id)) found.set(id, { id, name });
                  });
                } catch (_) { }
              }
            };
            await Promise.all(Array.from({ length: 4 }, worker));
          } catch (_) { }
          return Array.from(found.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
        })().catch(() => GENRES.slice());
      }
      return genrePromise;
    }
  };

  API.registerSource(provider);
})(window);
