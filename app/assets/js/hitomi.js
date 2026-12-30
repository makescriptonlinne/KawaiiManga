/* =========================================================
   HitomiLA · proveedor para KawaiiManga
   Índices binarios solicitados por Range; el B-tree y los IDs
   nunca se descargan completos. El proveedor es adulto y se
   registra solo como opción explícita del usuario en Ajustes.
   ========================================================= */
(function (global) {
  'use strict';

  const API = global.API;
  if (!API || !API.registerSource || !API.net || !API.models) return;

  const SRC = 'hitomi';
  const LTN = 'https://ltn.gold-usergeneratedcontent.net';
  const HOME_REF = 'https://hitomi.la/';
  const SEARCH_REF = 'https://hitomi.la/search.html';
  const NODE_BYTES = 464;
  const PAGE_SIZE = 24;
  const MAX_INDEX_DEPTH = 20;
  // El catálogo del sitio puede exceder varios cientos de miles de galerías.
  // Se conserva un techo de memoria explícito muy alto, pero no se corta a 300k.
  const SEARCH_CANDIDATE_LIMIT = 10000000;
  const SEARCH_SCAN_BYTES_LIMIT = 64 * 1024 * 1024;
  const metaCache = new Map();
  let genreCatalogPromise = null;
  let indexVersionPromise = null;
  let resolverPromise = null;

  async function retryHitomiRequest(request) {
    let lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { return await request(); }
      catch (error) {
        lastError = error;
        const status = Number(error && error.status);
        const transient = error && (status === 0 || status === 408 || status === 429 || (status >= 500 && status <= 599) || /source exhausted prematurely|unexpected end of stream|connection reset|timed? out/i.test(error.message || ''));
        if (!transient || attempt === 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
      }
    }
    throw lastError;
  }

  function refHeaders(range) {
    const h = { Referer: SEARCH_REF, Accept: '*/*', 'Accept-Encoding': 'identity' };
    if (range) h.Range = 'bytes=' + range[0] + '-' + range[1];
    return h;
  }

  async function readRange(url, start, length, allowEnd) {
    if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(length) || length <= 0) {
      throw new Error('Rango Hitomi inválido');
    }
    let response;
    try {
      response = await retryHitomiRequest(() => API.net.getBytes(url, {
        headers: refHeaders([start, start + length - 1]),
        ttl: 60 * 1000
      }));
    } catch (e) {
      if (allowEnd && e && e.status === 416) return new Uint8Array(0);
      throw e;
    }
    if (response.status !== 206 && !(response.status === 200 && response.bytes.length === length)) {
      throw new Error('El servidor Hitomi no respetó el rango solicitado (HTTP ' + response.status + ')');
    }
    if (response.bytes.length !== length) {
      if (allowEnd && response.bytes.length < length) return response.bytes;
      throw new Error('Respuesta parcial de Hitomi incompleta');
    }
    return response.bytes;
  }

  function viewOf(bytes) {
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  function readU64(view, offset) {
    return view.getUint32(offset, false) * 4294967296 + view.getUint32(offset + 4, false);
  }

  function decodeNode(bytes) {
    if (bytes.length !== NODE_BYTES) throw new Error('Nodo del índice Hitomi con tamaño inesperado');
    const view = viewOf(bytes);
    let pos = 0;
    const keyCount = view.getInt32(pos, false); pos += 4;
    if (keyCount < 0 || keyCount > 16) throw new Error('Nodo B-tree Hitomi inválido');
    const keys = [];
    for (let i = 0; i < keyCount; i++) {
      const size = view.getInt32(pos, false); pos += 4;
      if (size < 1 || size > 32 || pos + size > bytes.length) throw new Error('Clave B-tree Hitomi inválida');
      keys.push(bytes.slice(pos, pos + size));
      pos += size;
    }
    const dataCount = view.getInt32(pos, false); pos += 4;
    if (dataCount !== keyCount) throw new Error('Entradas B-tree Hitomi incoherentes');
    const data = [];
    for (let i = 0; i < dataCount; i++) {
      const offset = readU64(view, pos); pos += 8;
      const length = view.getInt32(pos, false); pos += 4;
      if (!Number.isSafeInteger(offset) || offset < 0 || length < 4) throw new Error('Ubicación de búsqueda Hitomi inválida');
      data.push({ offset, length });
    }
    const childCount = 17;
    if (pos + childCount * 8 > bytes.length) throw new Error('Hijos B-tree Hitomi inválidos');
    const children = [];
    for (let i = 0; i < childCount; i++) { children.push(readU64(view, pos)); pos += 8; }
    return { keys, data, children };
  }

  function comparePrefix(queryKey, storedKey) {
    const n = Math.min(queryKey.length, storedKey.length);
    for (let i = 0; i < n; i++) {
      if (queryKey[i] < storedKey[i]) return -1;
      if (queryKey[i] > storedKey[i]) return 1;
    }
    return 0;
  }

  async function getIndexVersion() {
    if (!indexVersionPromise) {
      indexVersionPromise = API.net.getText(LTN + '/galleriesindex/version', {
        headers: { Referer: SEARCH_REF }, ttl: 10 * 60 * 1000
      }).then((value) => {
        const version = String(value || '').trim();
        if (!/^\d+$/.test(version)) throw new Error('Versión del índice Hitomi no válida');
        return version;
      }).catch((e) => { indexVersionPromise = null; throw e; });
    }
    return indexVersionPromise;
  }

  async function findSearchData(key) {
    const version = await getIndexVersion();
    const indexUrl = LTN + '/galleriesindex/galleries.' + version + '.index';
    let address = 0;
    for (let depth = 0; depth < MAX_INDEX_DEPTH; depth++) {
      const node = decodeNode(await readRange(indexUrl, address, NODE_BYTES, false));
      if (!node.keys.length) return null;
      let where = 0;
      while (where < node.keys.length && comparePrefix(key, node.keys[where]) > 0) where++;
      if (where < node.keys.length && comparePrefix(key, node.keys[where]) === 0) return { version, item: node.data[where] };
      if (where >= node.children.length || !node.children[where]) return null;
      address = node.children[where];
    }
    throw new Error('El índice Hitomi excede la profundidad permitida');
  }

  async function searchEntry(term, version) {
    const found = await findSearchData(hexToBytes(await API.net.sha256Hex(term)));
    if (!found || !found.item) return null;
    const dataUrl = LTN + '/galleriesindex/galleries.' + (version || found.version) + '.data';
    const countBytes = await readRange(dataUrl, found.item.offset, 4, false);
    const count = viewOf(countBytes).getInt32(0, false);
    if (count < 0 || count > 10000000 || found.item.length !== count * 4 + 4) return null;
    return { url: dataUrl, offset: found.item.offset + 4, count };
  }

  async function scanIds(source, visitor, maxBytes) {
    const totalBytes = source.count * 4;
    if (totalBytes > maxBytes) throw new Error('La consulta es demasiado amplia para combinarse con seguridad. Añade otra palabra o etiqueta.');
    const chunkBytes = 65536;
    for (let offset = 0; offset < totalBytes; offset += chunkBytes) {
      const length = Math.min(chunkBytes, totalBytes - offset);
      const bytes = await readRange(source.url, source.offset + offset, length, false);
      const view = viewOf(bytes);
      for (let i = 0; i < view.byteLength; i += 4) visitor(view.getInt32(i, false));
    }
  }

  async function readNozomiAll(path, maxIds) {
    const ids = [];
    const chunkBytes = 65536;
    for (let offset = 0; offset < maxIds * 4; offset += chunkBytes) {
      const bytes = await readRange(LTN + path, offset, chunkBytes, true);
      if (bytes.length % 4 !== 0) throw new Error('El índice Nozomi devolvió un fragmento desalineado');
      for (let i = 0; i + 3 < bytes.length; i += 4) ids.push(viewOf(bytes.subarray(i, i + 4)).getInt32(0, false));
      if (bytes.length < chunkBytes) break;
    }
    if (ids.length >= maxIds) throw new Error('La consulta devuelve demasiados candidatos para combinarse. Añade otra palabra o busca por una sola etiqueta.');
    return ids;
  }

  async function readSearchPage(query, page) {
    const normalized = String(query || '').trim().toLowerCase().replace(/[“”‘’]/g, "'");
    if (!normalized) return [];
    const tokens = [];
    normalized.split(/\s+/).filter(Boolean).forEach((rawToken) => {
      const negative = rawToken.charAt(0) === '-';
      const value = rawToken.replace(/^-+/, '');
      if (value.indexOf(':') >= 0) tokens.push({ negative, value });
      else value.replace(/_/g, ' ').split(/\s+/).filter(Boolean).forEach((part) => tokens.push({ negative, value: part }));
    });
    if (!tokens.length) return [];

    // Una sola faceta usa el índice Nozomi oficial y pagina directamente por Range.
    if (tokens.length === 1 && !tokens[0].negative) {
      const path = queryNozomiPath(tokens[0].value);
      if (path) return readNozomi(path, page || 0);
    }

    const version = await getIndexVersion();
    const sources = [];
    for (const token of tokens) {
      const path = queryNozomiPath(token.value);
      if (path) sources.push({ negative: token.negative, path, count: null });
      else {
        if (token.value.indexOf(':') >= 0) continue;
        const entry = await searchEntry(token.value, version);
        if (!entry) { if (!token.negative) return []; else continue; }
        sources.push({ negative: token.negative, entry, count: entry.count });
      }
    }
    const positives = sources.filter((s) => !s.negative);
    const negatives = sources.filter((s) => s.negative);
    if (!positives.length) return [];

    // Comenzar con la fuente acotable más pequeña evita materializar índices enteros.
    positives.sort((a, b) => (a.count == null ? Infinity : a.count) - (b.count == null ? Infinity : b.count));
    let candidate;
    const first = positives.shift();
    if (first.entry) {
      if (first.count > SEARCH_CANDIDATE_LIMIT) throw new Error('La búsqueda es demasiado amplia para cruzar sus términos. Añade otra palabra.');
      candidate = [];
      await scanIds(first.entry, (id) => candidate.push(id), SEARCH_CANDIDATE_LIMIT * 4);
    } else candidate = await readNozomiAll(first.path, SEARCH_CANDIDATE_LIMIT);
    const filterAgainst = async (current, source) => {
      if (!current.length) return current;
      const candidates = new Set(current);
      const matched = new Set();
      const visit = (id) => { if (candidates.has(id)) matched.add(id); };
      if (source.entry) await scanIds(source.entry, visit, SEARCH_SCAN_BYTES_LIMIT);
      else {
        const ids = await readNozomiAll(source.path, SEARCH_SCAN_BYTES_LIMIT / 4);
        ids.forEach(visit);
      }
      return current.filter((id) => source.negative ? !matched.has(id) : matched.has(id));
    };
    for (const source of positives) candidate = await filterAgainst(candidate, source);
    for (const source of negatives) candidate = await filterAgainst(candidate, source);
    const skip = Math.max(0, Number(page) || 0) * PAGE_SIZE;
    return candidate.slice(skip, skip + PAGE_SIZE).map(String);
  }

  function hexToBytes(hex) {
    if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('Clave de búsqueda Hitomi inválida');
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  function queryNozomiPath(query) {
    const q = String(query || '').trim().replace(/_/g, ' ');
    const colon = q.indexOf(':');
    if (colon < 1) return null;
    const area = q.slice(0, colon).toLowerCase();
    const term = q.slice(colon + 1).trim();
    if (!term) return null;
    const safe = encodeURIComponent(term);
    if (area === 'language') return '/n/index-' + safe + '.nozomi';
    if (area === 'female' || area === 'male') return '/n/tag/' + area + '%3A' + safe + '-all.nozomi';
    if (['tag', 'artist', 'group', 'series', 'character', 'type'].indexOf(area) >= 0) {
      if (area === 'tag' && /^(female|male):/i.test(term)) {
        const colonAt = term.indexOf(':');
        return '/n/tag/' + term.slice(0, colonAt).toLowerCase() + '%3A' + encodeURIComponent(term.slice(colonAt + 1)) + '-all.nozomi';
      }
      return '/n/' + area + '/' + safe + '-all.nozomi';
    }
    return null;
  }

  async function readNozomi(path, page) {
    const offset = Math.max(0, Number(page) || 0) * PAGE_SIZE * 4;
    const bytes = await readRange(LTN + path, offset, PAGE_SIZE * 4, true);
    if (bytes.length % 4 !== 0) throw new Error('El índice Nozomi devolvió un ID incompleto');
    const ids = [];
    const view = viewOf(bytes);
    const count = Math.floor(bytes.length / 4);
    for (let i = 0; i < count; i++) ids.push(String(view.getInt32(i * 4, false)));
    return ids;
  }

  function parseResolver(script) {
    const marker = /\bm\s*:\s*function\s*\(\s*g\s*\)/.exec(script);
    if (!marker) throw new Error('No se encontró gg.m en Hitomi');
    const bodyStart = script.indexOf('{', marker.index);
    const returnAt = script.indexOf('return o', bodyStart);
    if (bodyStart < 0 || returnAt < 0) throw new Error('Función CDN Hitomi incompleta');
    const body = script.slice(bodyStart + 1, returnAt);
    const defaultMatch = /\bvar\s+o\s*=\s*([01])\s*;/.exec(body);
    if (!defaultMatch) throw new Error('Subdominio CDN predeterminado no encontrado');
    const defaultValue = Number(defaultMatch[1]);
    const switchAt = body.indexOf('switch');
    const switchOpen = switchAt >= 0 ? body.indexOf('{', switchAt) : -1;
    const switchText = switchOpen >= 0 ? body.slice(switchOpen + 1) : '';
    const tokens = /\bcase\s+(\d+)\s*:|\bo\s*=\s*([01])\s*;\s*break\s*;/g;
    const buckets = new Map();
    let pending = [];
    let match;
    while ((match = tokens.exec(switchText))) {
      if (match[1] !== undefined) pending.push(Number(match[1]));
      else {
        pending.forEach((bucket) => buckets.set(bucket, Number(match[2])));
        pending = [];
      }
    }
    const prefixMatch = /\bb\s*(?:=|:)\s*["'](\d+\/)\s*["']/.exec(script);
    if (!prefixMatch) throw new Error('Prefijo temporal CDN de Hitomi no encontrado');
    return {
      prefix: prefixMatch[1],
      m(bucket) { return buckets.has(bucket) ? buckets.get(bucket) : defaultValue; }
    };
  }

  async function getResolver() {
    if (!resolverPromise) {
      resolverPromise = API.net.getText(LTN + '/gg.js', {
        headers: { Referer: HOME_REF }, ttl: 10 * 60 * 1000
      }).then(parseResolver).catch((e) => { resolverPromise = null; throw e; });
    }
    return resolverPromise;
  }

  function fileBucket(hash) {
    if (!/^[0-9a-f]{64}$/i.test(hash || '')) throw new Error('Hash de archivo Hitomi no válido');
    return parseInt(hash.slice(-1) + hash.slice(-3, -1), 16);
  }

  function pageUrl(file, resolver) {
    const hash = String(file.hash || '').toLowerCase();
    const bucket = fileBucket(hash);
    const m = resolver.m(bucket);
    return 'https://w' + (1 + m) + '.gold-usergeneratedcontent.net/' + resolver.prefix + bucket + '/' + hash + '.webp';
  }

  function galleryFiles(info) {
    return (Array.isArray(info && info.files) ? info.files : []).filter((file) =>
      file && /^[0-9a-f]{64}$/i.test(String(file.hash || ''))
    );
  }

  function thumbnailUrl(hash, resolver) {
    hash = String(hash || '').toLowerCase();
    const bucket = fileBucket(hash);
    const host = (resolver.m(bucket) === 0 ? 'a' : 'b') + 'tn';
    return 'https://' + host + '.gold-usergeneratedcontent.net/webpbigtn/' +
      hash.slice(-1) + '/' + hash.slice(-3, -1) + '/' + hash + '.webp';
  }

  async function galleryInfo(id) {
    id = String(id || '').trim();
    if (!/^\d+$/.test(id)) throw new Error('ID Hitomi no válido');
    const cached = metaCache.get(id);
    if (cached && Date.now() - cached.time < 10 * 60 * 1000) return cached.value;
    const raw = await API.net.getText(LTN + '/galleries/' + id + '.js', {
      headers: { Referer: 'https://hitomi.la/reader/' + id + '.html' }, ttl: 10 * 60 * 1000
    });
    const json = String(raw || '').replace(/^\s*var\s+galleryinfo\s*=\s*/, '').replace(/;\s*$/, '');
    const info = JSON.parse(json);
    if (!info || !Array.isArray(info.files)) throw new Error('Metadatos Hitomi incompletos');
    metaCache.set(id, { time: Date.now(), value: info });
    if (metaCache.size > 48) metaCache.delete(metaCache.keys().next().value);
    return info;
  }

  function galleryModel(id, info, resolver) {
    const files = galleryFiles(info);
    const tags = (Array.isArray(info.tags) ? info.tags : []).map((tag) =>
      typeof tag === 'string' ? tag : (tag && (tag.tag || tag.name)) || ''
    ).filter(Boolean);
    const artists = (Array.isArray(info.artists) ? info.artists : []).map((x) =>
      typeof x === 'string' ? x : (x && (x.artist || x.name)) || ''
    ).filter(Boolean);
    const groups = (Array.isArray(info.groups) ? info.groups : []).map((x) =>
      typeof x === 'string' ? x : (x && (x.group || x.name)) || ''
    ).filter(Boolean);
    const lang = info.language && (info.language.name || info.language) || '';
    const title = info.title || info.japanese_title || ('Galería ' + id);
    let cover = '';
    if (resolver && files.length && files[0].hash) {
      try { cover = thumbnailUrl(files[0].hash, resolver); } catch (_) { cover = ''; }
    }
    const desc = [artists.length ? 'Artista: ' + artists.join(', ') : '', groups.length ? 'Grupo: ' + groups.join(', ') : '', files.length + ' páginas'].filter(Boolean).join(' · ');
    const model = API.models.manga({
      src: SRC, id, title, cover,
      type: String(info.type || 'Galería'),
      genres: tags,
      desc,
      chapters: files.length,
      updated: info.date || '',
      lang: typeof lang === 'string' ? lang : ''
    });
    const aliases = [info.japanese_title]
      .filter((value) => typeof value === 'string' && value.trim())
      .map((value) => value.trim())
      .filter((value, index, all) => value !== title && all.indexOf(value) === index);
    model.titleAlternates = aliases;
    return model;
  }

  async function enrich(ids) {
    let resolver = null;
    try { resolver = await getResolver(); } catch (_) { }
    const output = new Array(ids.length);
    let next = 0;
    const worker = async () => {
      while (true) {
        const index = next++;
        if (index >= ids.length) return;
        const id = String(ids[index]);
        try { output[index] = galleryModel(id, await galleryInfo(id), resolver); }
        catch (_) { output[index] = API.models.manga({ src: SRC, id, title: 'Galería ' + id, type: 'HitomiLA' }); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, ids.length) }, worker));
    return output;
  }

  async function browseIds(options) {
    const page = Math.max(0, Number(options && options.page) || 0);
    const genre = options && options.genre ? String(options.genre).toLowerCase() : '';
    const type = options && options.type ? String(options.type).toLowerCase() : '';
    let path;
    if (genre) path = queryNozomiPath(genre) || ('/type/' + encodeURIComponent(genre) + '-all.nozomi');
    else if (type && type !== 'todos' && ['doujinshi', 'manga', 'artistcg', 'imageset', 'gamecg'].indexOf(type) >= 0) path = '/n/type/' + encodeURIComponent(type) + '-all.nozomi';
      else if (options && options.order === 'latest') path = '/n/index-all.nozomi';
    else path = '/n/popular/today-all.nozomi';
    return readNozomi(path, page);
  }

  async function suggestGenres(query) {
    const raw = String(query || '').trim().toLowerCase().replace(/_/g, ' ');
    if (!raw) return [];
    const colon = raw.indexOf(':');
    const requestedNs = colon > 0 ? raw.slice(0, colon) : 'global';
    const term = colon > 0 ? raw.slice(colon + 1).trim() : raw;
    const namespaces = ['global', 'tag', 'female', 'male', 'type'];
    const endpointNs = namespaces.indexOf(requestedNs) >= 0 ? requestedNs : 'global';
    if (!term) return [];
    const path = term.split('').map((character) => character === '.' ? 'dot' : character === '/' ? 'slash' : encodeURIComponent(character)).join('/');
    const entries = JSON.parse(await API.net.getText('https://tagindex.hitomi.la/' + endpointNs + '/' + path + '.json', { ttl: 10 * 60 * 1000 }));
    if (!Array.isArray(entries)) return [];
    const allowedTypes = ['tag', 'female', 'male', 'type'];
    const allowedGalleryTypes = ['doujinshi', 'manga', 'artistcg', 'gamecg', 'imageset'];
    const output = [];
    const seen = new Set();
    entries.forEach((entry) => {
      if (!Array.isArray(entry) || typeof entry[0] !== 'string') return;
      const name = entry[0];
      const type = String(entry[2] || '').toLowerCase();
      if (allowedTypes.indexOf(type) < 0 || (type === 'type' && allowedGalleryTypes.indexOf(name.toLowerCase()) < 0)) return;
      if (requestedNs !== 'global' && requestedNs !== type) return;
      const id = (type === 'type' ? 'type:' : type + ':') + name;
      if (seen.has(id)) return;
      seen.add(id);
      output.push({ id, name: name + (type === 'female' ? ' · F' : type === 'male' ? ' · M' : ''), count: Number(entry[1]) || 0, kind: type });
    });
    return output.sort((a, b) => b.count - a.count);
  }

  async function loadGenreCatalog() {
    if (!genreCatalogPromise) {
      genreCatalogPromise = (async () => {
        const letters = ['123'].concat('abcdefghijklmnopqrstuvwxyz'.split(''));
        const pages = [];
        let cursor = 0;
        const worker = async () => {
          while (cursor < letters.length) {
            const letter = letters[cursor++];
            pages.push(await API.net.getText('https://hitomi.la/alltags-' + letter + '.html', { headers: { Referer: HOME_REF }, ttl: 60 * 60 * 1000 }));
          }
        };
        await Promise.all(Array.from({ length: 4 }, worker));
        const result = new Map();
        pages.forEach((html) => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          doc.querySelectorAll('.content .posts a[href^="/tag/"]').forEach((anchor) => {
            let path = anchor.getAttribute('href') || '';
            try { path = decodeURIComponent(path); } catch (_) { }
            const raw = path.replace(/^\/tag\//, '').replace(/-all\.html$/, '').replace(/_/g, ' ').trim();
            if (!raw) return;
            const id = 'tag:' + raw;
            if (!result.has(id)) result.set(id, { id, name: raw, count: Number((anchor.parentElement.textContent.match(/\((\d+)\)/) || [])[1]) || 0 });
          });
        });
        const galleryTypes = [
          { id: 'type:doujinshi', name: 'Doujinshi', count: 0 },
          { id: 'type:manga', name: 'Manga', count: 0 },
          { id: 'type:artistcg', name: 'Artist CG', count: 0 },
          { id: 'type:gamecg', name: 'Game CG', count: 0 },
          { id: 'type:imageset', name: 'Conjuntos de imágenes', count: 0 }
        ];
        return galleryTypes.concat(Array.from(result.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)));
      })().catch((error) => { genreCatalogPromise = null; throw error; });
    }
    return genreCatalogPromise;
  }

  const provider = {
    id: SRC,
    name: 'HitomiLA',
    tag: '+18 · global',
    color: '#bd5cff',
    adult: true,
    capabilities: { sortOrders: ['popular', 'latest'], genreIndex: true, searchPagination: true, browsePagination: true, reader: true, pageReader: true },

    async ping() {
      const version = await getIndexVersion();
      if (!version) throw new Error('Índice Hitomi no disponible');
      return true;
    },

    async home() {
      const [recentIds, popularIds] = await Promise.all([
        readNozomi('/n/index-all.nozomi', 0),
        readNozomi('/n/popular/today-all.nozomi', 0)
      ]);
      const unique = Array.from(new Set(recentIds.concat(popularIds)));
      const cards = await enrich(unique);
      const byGallery = new Map(cards.map((item) => [item.id, item]));
      return {
        hero: popularIds.slice(0, 5).map((id) => byGallery.get(id)).filter(Boolean),
        rows: [
          { title: 'Añadidos recientemente', items: recentIds.map((id) => byGallery.get(id)).filter(Boolean), href: '#/catalog?src=hitomi&order=latest' },
          { title: 'Populares hoy', items: popularIds.map((id) => byGallery.get(id)).filter(Boolean), href: '#/catalog?src=hitomi&order=popular' }
        ]
      };
    },

    async browse(options) {
      const ids = await browseIds(options || {});
      return { items: await enrich(ids), hasMore: ids.length === PAGE_SIZE };
    },

    async search(query, page) {
      const routedPath = queryNozomiPath(query);
      let ids;
      if (routedPath) ids = await readNozomi(routedPath, page || 0);
      else ids = await readSearchPage(query, page || 0);
      return { items: await enrich(ids), hasMore: ids.length === PAGE_SIZE };
    },

    suggestGenres,

    async detail(id) {
      const info = await galleryInfo(id);
      let resolver = null;
      try { resolver = await getResolver(); } catch (_) { }
      const manga = galleryModel(String(id), info, resolver);
      const chapter = API.models.chapter({
        src: SRC, id: String(id), mangaId: String(id), num: 1,
        label: 'Leer · ' + galleryFiles(info).length + ' páginas',
        pages: galleryFiles(info).length,
        lang: info.language && (info.language.name || info.language) || ''
      });
      return { manga, chapters: [chapter] };
    },

    async pages(chapterId) {
      const info = await galleryInfo(chapterId);
      const resolver = await getResolver();
      return galleryFiles(info).map((file) => pageUrl(file, resolver));
    },

    genres() {
      return loadGenreCatalog().catch(() => [
        { id: 'type:doujinshi', name: 'Doujinshi' },
        { id: 'type:manga', name: 'Manga' },
        { id: 'type:artistcg', name: 'Artist CG' },
        { id: 'type:imageset', name: 'Conjuntos de imágenes' },
        { id: 'type:gamecg', name: 'Game CG' },
        { id: 'tag:action', name: 'Acción' },
        { id: 'tag:adventure', name: 'Aventura' },
        { id: 'tag:comedy', name: 'Comedia' },
        { id: 'tag:drama', name: 'Drama' },
        { id: 'tag:fantasy', name: 'Fantasía' },
        { id: 'tag:romance', name: 'Romance' },
        { id: 'tag:school', name: 'Escolar' },
        { id: 'tag:schoolgirl', name: 'Vida escolar' },
        { id: 'tag:science fiction', name: 'Ciencia ficción' },
        { id: 'tag:parody', name: 'Parodia' },
        { id: 'tag:original', name: 'Original' },
        { id: 'tag:full color', name: 'A todo color' },
        { id: 'tag:monochrome', name: 'Monocromo' },
        { id: 'tag:anthology', name: 'Antología' },
        { id: 'tag:4koma', name: '4-koma' },
        { id: 'tag:comic', name: 'Cómic' },
        { id: 'tag:novel', name: 'Novela' },
        { id: 'tag:western', name: 'Occidental' },
        { id: 'tag:traditional', name: 'Tradicional' },
        { id: 'tag:comic market', name: 'Comic Market' },
        { id: 'tag:school swimsuit', name: 'Uniforme escolar' },
        { id: 'tag:animal', name: 'Animales' },
        { id: 'tag:monster', name: 'Monstruos' },
        { id: 'tag:robot', name: 'Robots' },
        { id: 'tag:military', name: 'Militar' },
        { id: 'tag:historical', name: 'Histórico' },
        { id: 'tag:maid', name: 'Sirvienta' },
        { id: 'tag:megane', name: 'Gafas' },
        { id: 'tag:kimono', name: 'Kimono' },
        { id: 'tag:swimsuit', name: 'Traje de baño' },
        { id: 'tag:制服', name: 'Uniforme' },
        { id: 'tag:twins', name: 'Gemelos' },
        { id: 'tag:teacher', name: 'Docentes' },
        { id: 'tag:office lady', name: 'Oficina' },
        { id: 'tag:cosplay', name: 'Cosplay' },
        { id: 'tag:crossdressing', name: 'Disfraz' },
        { id: 'tag:gender bender', name: 'Cambio de género' },
        { id: 'tag:shota', name: 'Shōta' },
        { id: 'tag:loli', name: 'Loli' },
        { id: 'tag:yaoi', name: 'Yaoi' },
        { id: 'tag:yuri', name: 'Yuri' },
        { id: 'tag:western', name: 'Estilo occidental' },
        { id: 'tag:dark skin', name: 'Piel oscura' },
        { id: 'tag:tanlines', name: 'Marcas de bronceado' },
        { id: 'tag:twintails', name: 'Coletas dobles' },
        { id: 'tag:ponytail', name: 'Cola de caballo' },
        { id: 'tag:short hair', name: 'Cabello corto' },
        { id: 'tag:long hair', name: 'Cabello largo' },
        { id: 'tag:glasses', name: 'Gafas' },
        { id: 'tag:elf', name: 'Elfos' },
        { id: 'tag:kemonomimi', name: 'Orejas animales' },
        { id: 'tag:monster girl', name: 'Chicas monstruo' },
        { id: 'tag:catgirl', name: 'Chicas gato' },
        { id: 'tag:fox girl', name: 'Chicas zorro' },
        { id: 'tag:tentacles', name: 'Tentáculos' },
        { id: 'tag:mind control', name: 'Control mental' },
        { id: 'tag:netorare', name: 'NTR' },
        { id: 'tag:netori', name: 'Netori' },
        { id: 'tag:mind break', name: 'Ruptura psicológica' },
        { id: 'tag:anal', name: 'Anal' },
        { id: 'tag:big breasts', name: 'Pechos grandes' },
        { id: 'tag:small breasts', name: 'Pechos pequeños' },
        { id: 'tag:sole female', name: 'Una mujer' },
        { id: 'tag:sole male', name: 'Un hombre' },
        { id: 'tag:group', name: 'Grupo' },
        { id: 'tag:multiple participants', name: 'Varios participantes' },
        { id: 'tag:uncensored', name: 'Sin censura' },
        { id: 'tag:full censorship', name: 'Censura completa' },
        { id: 'tag:translated', name: 'Traducido' },
        { id: 'tag:english', name: 'En inglés' },
        { id: 'tag:japanese', name: 'En japonés' },
        { id: 'tag:chinese', name: 'En chino' }
      ]);
    }
  };

  API.registerSource(provider);
})(window);
