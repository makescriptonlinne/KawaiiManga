const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function loadMangaUpdates(file, requestStub) {
  let registered;
  const API = {
    registerSource(source) { registered = source; return true; },
    models: { manga(value) { return Object.assign({ src: '', id: '', title: '', cover: '', genres: [] }, value); } },
    net: { request: requestStub }
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { API, URL, window: { API }, setTimeout, Date, Promise, String, Number, Array, Object, JSON, RegExp, Error, Math });
  return registered;
}

function loadAnimeApi(file, requestStub) {
  const API = { net: { request: requestStub } };
  const context = { API, URLSearchParams, URL, setTimeout, clearTimeout, Date, Promise, Map, String, Number, Array, Object, JSON, RegExp, Error, Math };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context);
  return context.AnimeAPI;
}

test('MangaUpdates normaliza portada, filtra contenido adulto y conserva paginación', async () => {
  const calls = [];
  const source = loadMangaUpdates(path.join(root, 'app/assets/js/mangaupdates.js'), async (url, options) => {
    calls.push({ url, options });
    return { status: 200, body: JSON.stringify({ total_hits: 50, page: 1, per_page: 25, results: [
      { record: { series_id: 42, title: 'Ejemplo', url: 'https://www.mangaupdates.com/series/42/example', image: { url: { thumb: 'https://covers.test/a.jpg' } }, type: 'Manga', genres: [{ genre: 'Action' }], bayesian_rating: 8.6 } },
      { record: { series_id: 43, title: 'Oculto', type: 'Manga', genres: [{ genre: 'Adult' }] } }
    ] }) };
  });
  const result = await source.search('Ejemplo', 0);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].title, 'Ejemplo');
  assert.equal(result.items[0].cover, 'https://covers.test/a.jpg');
  assert.equal(result.items[0].rating, '8.6');
  assert.equal(result.hasMore, true);
  assert.equal(JSON.parse(calls[0].options.body).search, 'Ejemplo');
  assert.match(calls[0].options.headers['User-Agent'], /KawaiiManga/);
});

test('MangaUpdates ficha aporta aliases y bloquea enlaces fuera de su dominio', async () => {
  const source = loadMangaUpdates(path.join(root, 'app/assets/js/mangaupdates.js'), async (url) => ({ status: 200, body: JSON.stringify({ series_id: 42, title: 'Ejemplo', url: 'https://evil.test/track', associated: [{ title: 'Alias 1' }, { title: 'Ejemplo' }], genres: [] }) }));
  const detail = await source.detail('42');
  assert.deepEqual(Array.from(detail.manga.titleAlternates), ['Alias 1']);
  assert.equal(detail.manga.externalUrl, 'https://www.mangaupdates.com/series/42');
  assert.deepEqual(Array.from(detail.chapters), []);
});

test('Rule34 exige +18 y credenciales, pagina y excluye etiquetas bloqueadas', async () => {
  const calls = [];
  const anime = loadAnimeApi(path.join(root, 'app/assets/js/anime-api.js'), async (url) => {
    calls.push(url);
    const posts = Array.from({ length: 100 }, (_, index) => ({ id: String(index + 1), tags: 'anime character_one', rating: 'explicit', score: '12', preview_url: 'https://api-cdn.rule34.xxx/preview.jpg', file_url: 'https://api-cdn.rule34.xxx/file.jpg' }));
    return { status: 200, body: JSON.stringify(posts) };
  });
  assert.equal(anime.provider('rule34').adult, true);
  await assert.rejects(anime.search('rule34', 'anime'), /desactivado/);
  anime.setAdultAccessEnabled(true);
  anime.configureRule34('12345', 'a'.repeat(32));
  const result = await anime.search('rule34', 'anime', 0);
  assert.equal(result.items.length, 100);
  assert.equal(result.hasMore, true);
  const query = new URL(calls[0]).searchParams;
  assert.equal(query.get('pid'), '0');
  assert.match(query.get('tags'), /rating:explicit/);
  assert.match(query.get('tags'), /-loli/);
  assert.equal(query.get('api_key'), 'a'.repeat(32));
  await assert.rejects(anime.search('rule34', 'loli'), /menores/);
  anime.clearRule34Credentials();
  await assert.rejects(anime.search('rule34', 'anime'), /credenciales/);
});
