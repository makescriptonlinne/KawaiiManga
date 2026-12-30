const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const storage = new Map();
const localStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};
const calls = [];
const opened = [];
const window = {
  localStorage,
  location: { hash: '' },
  AnimeHTTP: {
    call(id, provider, action, args) {
      calls.push({ id, provider, action, args: JSON.parse(args) });
      setTimeout(() => window.__animeNativeResolve(id, { ok: true, data: [] }), 0);
    },
    setAdultAccessEnabled(value) { window.adultFlag = value; },
    openBrowserPage(url, title, provider) { opened.push({ url, title, provider }); }
  }
};
const fakeDocument = { addEventListener() {} };
const context = vm.createContext({
  window,
  document: fakeDocument,
  localStorage,
  URL,
  URLSearchParams,
  setTimeout,
  clearTimeout,
  Map,
  Promise,
  console
});
vm.runInContext(fs.readFileSync('app/assets/js/anime-api.js', 'utf8'), context, { filename: 'anime-api.js' });
vm.runInContext(fs.readFileSync('app/assets/js/anime-app.js', 'utf8'), context, { filename: 'anime-app.js' });

function fakeView() {
  const form = {
    onsubmit: null,
    querySelector(selector) { return selector === 'button' ? { textContent: '' } : null; }
  };
  const input = { value: 'secret mission', focus() {} };
  const elements = {
    '#openManualProvider': { onclick: null, textContent: '' },
    '#openHentailaGenres': { onclick: null, textContent: '' },
    '#hentailaSearch': form,
    '#hentailaQuery': input,
    '#eromeSearch': form,
    '#eromeQuery': input,
    '#pornhubSearch': form,
    '#pornhubQuery': input
  };
  return {
    innerHTML: '',
    querySelector(selector) { return elements[selector] || null; },
    elements
  };
}

(async () => {
  const providers = window.AnimeAPI.providers;
  for (const id of ['erome', 'pornhub']) {
    const p = window.AnimeAPI.provider(id);
    assert.equal(p.adult, true, `${id} debe marcarse +18`);
    assert.equal(p.adultGroup, 'video', `${id} debe pertenecer a Video +18`);
    assert.equal(p.manualPage, true, `${id} debe abrirse en modo manual`);
  }
  const hentaila = window.AnimeAPI.provider('hentaila');
  assert.equal(hentaila.adult, true);
  assert.equal(hentaila.adultGroup, 'anime');
  assert.notEqual(hentaila.manualPage, true, 'Hentaila debe usar el catálogo nativo de metadatos públicos');
  assert.equal(hentaila.base, 'https://hentaila.io');

  await window.AnimeAPI.latestAll();
  await window.AnimeAPI.searchAll('query fixture');
  assert.equal(calls.some((x) => ['erome', 'pornhub', 'hentaila'].includes(x.provider)), false,
    'Las llamadas agregadas no deben consultar ningún proveedor adulto');
  assert.deepEqual(Array.from(providers.filter((p) => p.adult), (p) => p.id).sort(), ['erome', 'hentaila', 'pornhub', 'rule34']);

  const hiddenView = fakeView();
  await window.KawaiiAnimeApp.render([], {}, hiddenView, { adult: false });
  assert.doesNotMatch(hiddenView.innerHTML, /Erome|Pornhub|Hentaila\.io/,
    'Los nombres y enlaces de los proveedores no deben mostrarse con el acceso apagado');
  assert.match(hiddenView.innerHTML, /Proveedores \+18 ocultos/);
  const lockedView = fakeView();
  await window.KawaiiAnimeApp.render([], { provider: 'hentaila' }, lockedView, { adult: false });
  assert.match(lockedView.innerHTML, /Acceso desactivado/);
  assert.doesNotMatch(lockedView.innerHTML, /Erome|Pornhub|Hentaila\.io/);
  assert.equal(opened.length, 0, 'Una ruta +18 bloqueada no debe abrir páginas');

  const enabledView = fakeView();
  await window.KawaiiAnimeApp.render([], { provider: 'hentaila' }, enabledView, { adult: true });
  assert.match(enabledView.innerHTML, /Video \+18/);
  assert.match(enabledView.innerHTML, /Anime \+18/);
  assert.match(enabledView.innerHTML, /Erome/);
  assert.match(enabledView.innerHTML, /Pornhub/);
  assert.match(enabledView.innerHTML, /Hentaila\.io/);
  assert.match(enabledView.innerHTML, /Ver cat[aá]logo/);
  assert.match(enabledView.innerHTML, /G[eé]neros/);
  assert.match(enabledView.innerHTML, /Hentaila\.io/);
  assert.equal(calls.some((x) => x.provider === 'hentaila' && x.action === 'latest'), true,
    'El catálogo nativo Hentaila debe consultar tarjetas públicas cuando el gate está activo');

  await window.KawaiiAnimeApp.render(['search'], { provider: 'hentaila', q: 'secret mission' }, fakeView(), { adult: true });
  assert.equal(calls.some((x) => x.provider === 'hentaila' && x.action === 'search' && x.args.q === 'secret mission'), true,
    'La búsqueda nativa debe pasar la consulta al proveedor seleccionado');
  await window.KawaiiAnimeApp.render(['genres'], { provider: 'hentaila' }, fakeView(), { adult: true });
  assert.equal(calls.some((x) => x.provider === 'hentaila' && x.action === 'genres'), true,
    'Las categorías deben consultar las etiquetas públicas del proveedor');
  assert.equal(opened.some((entry) => entry.provider === 'hentaila'), false,
    'El catálogo nativo no debe abrir una página hasta que el usuario elija un episodio');

  for (const fixture of [
    { id: 'erome', expected: 'https://www.erome.com/search?q=secret%20mission' },
    { id: 'pornhub', expected: 'https://www.pornhub.com/video/search?search=secret%20mission' }
  ]) {
    const videoView = fakeView();
    await window.KawaiiAnimeApp.render([], { provider: fixture.id }, videoView, { adult: true });
    assert.match(videoView.innerHTML, /anime-official-note/);
    assert.match(videoView.innerHTML, /Abrir catálogo oficial/);
    videoView.elements['#' + fixture.id + 'Search'].onsubmit({ preventDefault() {} });
    assert.equal(opened.at(-1).url, fixture.expected);
    assert.equal(opened.at(-1).provider, fixture.id);
  }

  const bridge = fs.readFileSync('app/java/com/kawaiimanga/app/AnimeBridge.java', 'utf8');
  assert.match(bridge, /!this\.adultAccessEnabled\s*\|\|\s*!isAllowedAdultPage/);
  assert.match(bridge, /"https"\.equalsIgnoreCase\(uri\.getScheme\(\)\)/,
    'La navegación adulta debe exigir HTTPS');
  for (const domain of ['erome.com', 'pornhub.com', 'hentaila.io']) assert.ok(bridge.includes(domain));
  assert.match(bridge, /isAdultProvider\(providerId\)\s*&&\s*!this\.adultAccessEnabled/);
  const pageActivity = fs.readFileSync('app/java/com/kawaiimanga/app/AnimePageActivity.java', 'utf8');
  assert.match(pageActivity, /AnimePageActivity\.isAdultProvider\(provider\)\s*&&\s*!AnimePageActivity\.isAllowedAdultUrl\(provider, next\)/,
    'El WebView debe restringir también las navegaciones posteriores y redirecciones');
  assert.match(pageActivity, /"https"\.equalsIgnoreCase\(uri\.getScheme\(\)\)/);
  for (const domain of ['erome.com', 'pornhub.com', 'hentaila.io']) assert.ok(pageActivity.includes(domain));
  const providersJava = fs.readFileSync('app/java/com/example/animestreaming/VerifiedAnimeProviders.java', 'utf8');
  assert.ok(providersJava.includes('doc.select("a.a_item[href*=/ver/]")'),
    'Las tarjetas nativas deben partir de los elementos de catálogo públicos');
  assert.ok(providersJava.includes('doc.select("a.cat_item[href^=/genero/]")'),
    'La lista de categorías debe omitir menús repetidos y usar las tarjetas de género');
  assert.ok(providersJava.includes('doc.select(".video_tags a[href^=/genero/]")'),
    'Las fichas deben leer los tags del contenido, no el menú global');
  assert.match(providersJava, /normalized\.contains\("lolicon"\).*normalized\.contains\("shota"\)/s,
    'Las etiquetas sexualizadas de menores conocidas deben quedar excluidas del índice nativo');
  assert.match(providersJava, /Episodio oficial · WebView/,
    'Los episodios de Hentaila solo deben abrirse en el sitio oficial');
  console.log('OK: catálogo/metadatos Hentaila, categorías seguras, separación aggregate, gate adulto y WebView oficial.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
