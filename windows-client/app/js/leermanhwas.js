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
  function pageExists(d, page) {
    const wanted = Number(page) + 1;
    if (d.querySelector('#pagination a[data-page="' + wanted + '"]')) return true;
    for (const a of d.querySelectorAll('#pagination a[href]')) {
      const href = a.getAttribute('href') || '';
      const pathMatch = href.match(/\/page\/(\d+)\//) || href.match(/[?&]page=(\d+)/);
      if (pathMatch && Number(pathMatch[1]) > Number(page) + 1) return true;
      if (/^(»|›|next|siguiente)$/i.test(text(a)) && !a.classList.contains('disabled')) return true;
    }
    return false;
  }
  async function getPage(url, ttl) {
    return API.net.getText(url, { headers: HTML_HEADERS, ttl: ttl || 3 * 60000 });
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
      const html = await getPage(BASE + '/', 30000);
      if (!/<(?:div|section)[^>]+class=["'][^"']*latest-(?:list|item)/i.test(html)) throw new Error('No se reconoce el catálogo de LeerManhwas');
      return true;
    },

    async home() {
      const html = await getPage(BASE + '/', 2 * 60000);
      const parsed = cards(html);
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
      const parsed = cards(await getPage(url));
      return { items: parsed.items, hasMore: parsed.items.length > 0 && pageExists(parsed.doc, page) };
    },

    async search(query, page) {
      const q = String(query || '').trim();
      if (!q) return { items: [], hasMore: false };
      const p = Math.max(0, Number(page) || 0);
      const url = BASE + '/search/?s=' + encodeURIComponent(q) + (p > 0 ? '&page=' + (p + 1) : '');
      const parsed = cards(await getPage(url, 2 * 60000));
      return { items: parsed.items, hasMore: parsed.items.length > 0 && pageExists(parsed.doc, p) };
    },

    async detail(id) {
      const slug = String(id || '').trim().replace(/^\/+|\/+$/g, '');
      if (!slug || /[?#]/.test(slug)) throw new Error('Identificador de LeerManhwas no válido');
      const d = doc(await getPage(BASE + '/manhwa/' + encodeURIComponent(slug) + '/', 4 * 60000));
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
      d.querySelectorAll('ul.chapter-list a.leermos, ul.chapter-list a[href*="/capitulo-"]').forEach((a) => {
        const href = absolute(a.getAttribute('href'));
        const idMatch = href.match(/\/manhwa\/([^/]+\/capitulo-[^/]+)\/?(?:[?#].*)?$/i);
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
      const url = /^https?:\/\//i.test(String(chapterId || ''))
        ? String(chapterId)
        : absolute(String(chapterId || '').replace(/^\/+/, '/'));
      const d = doc(await getPage(url, 60000));
      const output = [];
      const seen = new Set();
      d.querySelectorAll('.reading-content img, .reading-img img, img').forEach((image) => {
        const candidate = attr(image, ['data-src', 'data-lazy-src', 'data-original', 'src']);
        if (!candidate || !/\/online\/[^?#]+\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(candidate)) return;
        const resolved = absolute(candidate);
        if (!/^https:\/\/cdn\d*\.leermanhwas\.com\//i.test(resolved) || seen.has(resolved)) return;
        seen.add(resolved);
        output.push(resolved);
      });
      output.sort((a, b) => {
        const pa = Number((a.match(/\/(\d+)-60\.(?:jpe?g|png|webp)/i) || [])[1]) || 0;
        const pb = Number((b.match(/\/(\d+)-60\.(?:jpe?g|png|webp)/i) || [])[1]) || 0;
        return pa - pb;
      });
      return output;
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
