const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function response(status, body, url) {
  return { status, url, text: async () => typeof body === 'string' ? body : JSON.stringify(body) };
}

function loadApi(fetchStub, withAdult = false) {
  const storage = new Map();
  const context = {
    URL, URLSearchParams, AbortController, TextEncoder, setTimeout, clearTimeout,
    fetch: fetchStub,
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null; },
      setItem(key, value) { storage.set(key, String(value)); },
      removeItem(key) { storage.delete(key); }
    },
    btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
    atob: (value) => Buffer.from(value, 'base64').toString('binary')
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'app/assets/js/api.js'), 'utf8'), context, { filename: 'api.js' });
  if (withAdult) {
    context.DOMParser = FakeDOMParser;
    vm.runInContext(fs.readFileSync(path.join(root, 'app/assets/js/adult-providers.js'), 'utf8'), context, { filename: 'adult-providers.js' });
    context.API.setAdultAccessGuard(() => true);
  }
  return context.API;
}

function makeChapter(index) {
  return { id: 'chapter-' + index, attributes: { chapter: String(index), title: '', translatedLanguage: 'en', pages: 20, publishAt: '2024-01-01T00:00:00+00:00' } };
}

function makeMangaResponse() {
  return { data: { id: 'manga-fixture', attributes: { title: { en: 'Fixture Manga' }, status: 'completed', description: {} }, relationships: [] } };
}

function FakeElement(attrs, text = '') {
  this.attrs = attrs;
  this.textContent = text;
  this.id = attrs.id || '';
  this.className = attrs.class || '';
  this.parentElement = null;
}
FakeElement.prototype.getAttribute = function (name) { return this.attrs[name] || null; };
FakeElement.prototype.querySelector = function () { return null; };
FakeElement.prototype.closest = function () { return null; };

class FakeDocument {
  constructor(markup) { this.markup = String(markup || ''); }
  querySelector(selector) {
    const heading = this.markup.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    if (heading && /h1|\.title|\.series-title/.test(selector)) return { textContent: heading[1].replace(/<[^>]+>/g, '') };
    return null;
  }
  querySelectorAll(selector) {
    const selectors = selector.split(',').map((part) => part.trim());
    if (selectors.some((part) => /^a(?:\[|$)/i.test(part))) {
      const anchors = Array.from(this.markup.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)).map((match) => {
        const attrs = {};
        for (const attr of match[1].matchAll(/([\w-]+)\s*=\s*["']([^"']*)["']/g)) attrs[attr[1].toLowerCase()] = attr[2];
        return new FakeElement(attrs, match[2].replace(/<[^>]+>/g, ''));
      });
      return anchors.filter((anchor) => selectors.some((part) => {
        const match = part.match(/href\*=["']([^"']+)["']/i);
        return /^a(?:\[|$)/i.test(part) && (!match || String(anchor.getAttribute('href') || '').includes(match[1]));
      }));
    }
    if (selectors.some((part) => /(?:^|\s)img(?:\b|\[|#|\.)/i.test(part))) {
      return Array.from(this.markup.matchAll(/<img\b([^>]*)>/gi)).map((match) => {
        const attrs = {};
        for (const attr of match[1].matchAll(/([\w-]+)\s*=\s*["']([^"']*)["']/g)) attrs[attr[1].toLowerCase()] = attr[2];
        return new FakeElement(attrs);
      });
    }
    return [];
  }
}
class FakeDOMParser { parseFromString(markup) { return new FakeDocument(markup); } }

test('MangaDex carga secuencialmente más de 500 capítulos sin truncar la ficha', async () => {
  const offsets = [];
  const api = loadApi(async (url) => {
    const parsed = new URL(url);
    if (parsed.pathname === '/manga/manga-fixture') return response(200, makeMangaResponse(), url);
    if (parsed.pathname.endsWith('/feed')) {
      const offset = Number(parsed.searchParams.get('offset') || 0);
      offsets.push(offset);
      const total = 520;
      const data = Array.from({ length: Math.min(500, total - offset) }, (_, index) => makeChapter(offset + index + 1));
      return response(200, { data, total }, url);
    }
    if (parsed.pathname.includes('/statistics/manga/')) return response(200, { statistics: {} }, url);
    return response(404, {}, url);
  });
  const result = await api.byId('mangadex').detail('manga-fixture', { chapterLang: 'all' });
  assert.deepEqual(offsets, [0, 500]);
  assert.equal(result.chapters.length, 520);
  assert.equal(result.chapters[0].num, 1);
  assert.equal(result.chapters.at(-1).num, 520);
  assert.equal(result.manga.chapterListWarning, undefined);
  assert.equal(result.manga.chapterListTruncated, false);
});

test('MangaDex conserva capítulos parciales y presenta advertencia cuando falla la página siguiente', async () => {
  const offsets = [];
  const api = loadApi(async (url) => {
    const parsed = new URL(url);
    if (parsed.pathname === '/manga/manga-fixture') return response(200, makeMangaResponse(), url);
    if (parsed.pathname.endsWith('/feed')) {
      const offset = Number(parsed.searchParams.get('offset') || 0);
      offsets.push(offset);
      if (offset === 500) return response(503, { error: 'fixture' }, url);
      return response(200, { data: Array.from({ length: 500 }, (_, index) => makeChapter(index + 1)), total: 520 }, url);
    }
    if (parsed.pathname.includes('/statistics/manga/')) return response(200, { statistics: {} }, url);
    return response(404, {}, url);
  });
  const result = await api.byId('mangadex').detail('manga-fixture', { chapterLang: 'all' });
  assert.deepEqual(offsets, [0, 500, 500]);
  assert.equal(result.chapters.length, 500);
  assert.match(result.manga.chapterListWarning, /No se pudieron cargar todos los capítulos/);
});

test('MangaDex valida la respuesta at-home antes de leer campos de capítulo', async () => {
  const api = loadApi(async (url) => response(200, { baseUrl: 'https://uploads.mangadex.org', chapter: null }, url));
  await assert.rejects(api.byId('mangadex').pages('chapter-fixture', 'manga-fixture'), /datos de capítulo incompletos/);
});

test('Hentai2Read solicita las páginas únicamente del capítulo seleccionado', async () => {
  const requested = [];
  const api = loadApi(async (url) => {
    requested.push(url);
    if (url === 'https://hentai2read.com/doujinshi/fixture') {
      return response(200, '<h1>Serie de prueba</h1><a href="/doujinshi/fixture/reader/chapter-1">Capítulo 1</a><a href="/doujinshi/fixture/reader/chapter-2">Capítulo 2</a>', url);
    }
    if (url.endsWith('/reader/chapter-1')) return response(200, '<div id="reader"><img id="page_image" src="https://images.example/chapter-1.jpg"></div>', url);
    if (url.endsWith('/reader/chapter-2')) return response(200, '<div id="reader"><img id="page_image" src="https://images.example/chapter-2.jpg"></div>', url);
    return response(404, '', url);
  }, true);
  const source = api.byId('hentai2read');
  const detail = await source.detail('doujinshi/fixture');
  assert.equal(detail.chapters.length, 2);
  const chosen = detail.chapters[0];
  const pages = await source.pages(chosen.id, 'doujinshi/fixture');
  assert.deepEqual(Array.from(pages), ['https://images.example/chapter-1.jpg']);
  assert.equal(requested.filter((url) => url.includes('/reader/')).length, 1);
  assert.equal(requested.some((url) => url.endsWith('/reader/chapter-2')), false);
  await assert.rejects(source.pages('https://attacker.example/reader/chapter-1', 'doujinshi/fixture'), /no pertenece al lector oficial/);
});
