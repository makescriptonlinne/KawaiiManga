'use strict';

const { app, BrowserWindow, Menu, ipcMain, protocol, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');

protocol.registerSchemesAsPrivileged([
  { scheme: 'kawaii', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: 'kmstream', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

const APP_ROOT = path.join(__dirname, 'app');
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const SPECIAL_REFERERS = new Map([
  ['img1mw.xyz', 'https://manhwaweb.com/'], ['img2mw.xyz', 'https://manhwaweb.com/'],
  ['uploads.manhwaweb.com', 'https://manhwaweb.com/'], ['imagizer.imageshack.com', 'https://manhwaweb.com/'],
  ['cdn.readdetectiveconan.com', 'https://mangapill.com/'], ['uploads.mangadex.org', 'https://mangadex.org/'],
  ['s4.anilist.co', 'https://anilist.co/'], ['img.anili.st', 'https://anilist.co/'],
  ['gold-usergeneratedcontent.net', 'https://hitomi.la/'], ['leermanhwas.com', 'https://leermanhwas.com/'],
  ['nhentai.net', 'https://nhentai.net/'], ['e-hentai.org', 'https://e-hentai.org/'],
  ['exhentai.org', 'https://exhentai.org/'], ['ehgt.org', 'https://e-hentai.org/'],
  ['hentaiera.com', 'https://hentaiera.com/'], ['imhentai.to', 'https://imhentai.to/'],
  ['hentai2read.com', 'https://hentai2read.com/'], ['hentainexus.com', 'https://hentainexus.com/']
]);
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
let mainWindow = null;
let animeProcess = null;
let workerBuffer = '';
let workerSequence = 0;
const workerRequests = new Map();

function isPublicHttpUrl(input) {
  try {
    const u = new URL(String(input));
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === '::1' || host === '0.0.0.0') return false;
    const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (v4) {
      const a = v4.slice(1).map(Number);
      if (a.some((x) => x > 255) || a[0] === 10 || a[0] === 127 || a[0] === 0 ||
          (a[0] === 169 && a[1] === 254) || (a[0] === 172 && a[1] >= 16 && a[1] <= 31) ||
          (a[0] === 192 && a[1] === 168) || (a[0] === 100 && a[1] >= 64 && a[1] <= 127)) return false;
    }
    return true;
  } catch (_) { return false; }
}

function appFilePath(requestUrl) {
  const u = new URL(requestUrl);
  if (u.hostname !== 'app') throw new Error('Origen local desconocido');
  let pathname = decodeURIComponent(u.pathname || '/');
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(APP_ROOT, '.' + pathname);
  if (file !== APP_ROOT && !file.startsWith(APP_ROOT + path.sep)) throw new Error('Ruta local inválida');
    return file;
}

function mimeType(file) {
  return ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff',
    '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t' })[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function checkTrustedSender(event) {
  const url = event.senderFrame && event.senderFrame.url || '';
  if (!url.startsWith('kawaii://app/') && !url.startsWith('kmstream://app/')) throw new Error('Origen IPC no autorizado');
}

function parseHeaderJson(raw) {
  try { const obj = typeof raw === 'string' ? JSON.parse(raw) : raw; return obj && typeof obj === 'object' ? obj : {}; }
  catch (_) { return {}; }
}

async function doHttpRequest({ method = 'GET', url, headers = {}, body = '', responseType = 'text' } = {}) {
  if (!isPublicHttpUrl(url)) throw new Error('La dirección HTTP no es válida o está bloqueada por seguridad.');
  const parsed = new URL(url);
  const outHeaders = { 'User-Agent': USER_AGENT, Accept: '*/*', ...headers };
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!Object.keys(outHeaders).some((k) => k.toLowerCase() === 'referer')) {
    const match = Array.from(SPECIAL_REFERERS.entries()).find(([domain]) => host === domain || host.endsWith('.' + domain));
    if (match) outHeaders.Referer = match[1];
  }
  if (host.endsWith('mangadex.org') && !Object.keys(outHeaders).some((k) => k.toLowerCase() === 'user-agent')) outHeaders['User-Agent'] = 'KawaiiManga/1.0 (Windows; +https://kawaiimanga.app)';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, { method, headers: outHeaders, body: /^(GET|HEAD)$/i.test(method) ? undefined : body, signal: controller.signal, redirect: 'follow' });
    const bytes = Buffer.from(await response.arrayBuffer());
    const max = responseType === 'arraybuffer' ? 40 * 1024 * 1024 : 12 * 1024 * 1024;
    if (bytes.length > max) throw new Error('La respuesta excede el límite de tamaño permitido.');
    return responseType === 'arraybuffer'
      ? { status: response.status, body: bytes.toString('base64'), encoding: 'base64', url: response.url || url }
      : { status: response.status, body: bytes.toString('utf8'), url: response.url || url };
  } finally { clearTimeout(timer); }
}

function getJavaExecutable() {
  const bundled = path.join(process.resourcesPath, 'jre', 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
  if (app.isPackaged && fs.existsSync(bundled)) return bundled;
  return process.platform === 'win32' ? 'java.exe' : 'java';
}
function workerJarPath() {
  return app.isPackaged ? path.join(process.resourcesPath, 'anime-worker-all.jar') : path.join(__dirname, 'anime-worker', 'build', 'libs', 'anime-worker-all.jar');
}
function startAnimeWorker() {
  if (animeProcess && animeProcess.exitCode === null) return animeProcess;
  const jar = workerJarPath();
  if (!fs.existsSync(jar)) throw new Error('No se encontró anime-worker-all.jar. Ejecuta primero el build del worker.');
  animeProcess = spawn(getJavaExecutable(), ['-jar', jar], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  workerBuffer = '';
  animeProcess.stdout.setEncoding('utf8');
  animeProcess.stdout.on('data', (chunk) => {
    workerBuffer += chunk;
    const lines = workerBuffer.split(/\r?\n/); workerBuffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const response = JSON.parse(line);
        const pending = workerRequests.get(String(response.id));
        if (!pending) continue;
        workerRequests.delete(String(response.id));
        if (response.ok) pending.resolve(response.data);
        else pending.reject(new Error(response.error || 'Error de proveedor Anime'));
      } catch (err) { console.error('Respuesta inválida del worker Anime:', err.message); }
    }
  });
  animeProcess.stderr.setEncoding('utf8');
  animeProcess.stderr.on('data', (data) => console.error('[Anime worker]', data.trim()));
  animeProcess.on('error', (err) => failWorker(err));
  animeProcess.on('exit', (code) => {
    const err = new Error('El worker Anime finalizó' + (code == null ? '' : ' (código ' + code + ')'));
    failWorker(err); animeProcess = null;
  });
  return animeProcess;
}
function failWorker(error) {
  for (const pending of workerRequests.values()) pending.reject(error);
  workerRequests.clear();
}
function animeCommand(action, provider, args) {
  startAnimeWorker();
  const id = 'w' + (++workerSequence);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { workerRequests.delete(id); reject(new Error('Tiempo de espera agotado en proveedor Anime.')); }, 35000);
    workerRequests.set(id, {
      resolve(value) { clearTimeout(timer); resolve(value); },
      reject(error) { clearTimeout(timer); reject(error); }
    });
    try { animeProcess.stdin.write(JSON.stringify({ id, action, provider, args: args || {} }) + '\n'); }
    catch (err) { clearTimeout(timer); workerRequests.delete(id); reject(err); }
  });
}

function openProviderWindow(url, title = 'KawaiiManga · Sitio del proveedor') {
  if (!isPublicHttpUrl(url)) throw new Error('La página externa no usa HTTP o HTTPS.');
  const child = new BrowserWindow({ width: 1120, height: 820, minWidth: 760, minHeight: 560, title: String(title).slice(0, 120), backgroundColor: '#0a0912', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true } });
  child.webContents.setWindowOpenHandler(({ url: target }) => {
    if (isPublicHttpUrl(target)) { openProviderWindow(target, title); }
    return { action: 'deny' };
  });
  child.webContents.on('will-navigate', (event, target) => {
    if (!target.startsWith('http://') && !target.startsWith('https://')) event.preventDefault();
  });
  child.loadURL(url);
  return child;
}

function makeStreamUrl(url, referer, headers) {
  const args = new URLSearchParams({ url, referer: referer || '', headers: JSON.stringify(headers || {}) });
  return 'kmstream://app/proxy?' + args.toString();
}

async function streamRequest(request) {
  const incoming = new URL(request.url);
  const target = incoming.searchParams.get('url') || '';
  if (!isPublicHttpUrl(target)) return new Response('Invalid target', { status: 400, headers: { 'Access-Control-Allow-Origin': '*' } });
  const method = request.method;
  if (method === 'OPTIONS') return new Response(null, { status: 204, headers: {
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
    'Access-Control-Allow-Headers': 'Range,Origin,Accept,Content-Type,If-Range'
  } });
  const headers = parseHeaderJson(incoming.searchParams.get('headers'));
  const ref = incoming.searchParams.get('referer');
  if (ref && isPublicHttpUrl(ref)) headers.Referer = ref;
  headers['User-Agent'] = USER_AGENT;
  for (const key of ['range', 'accept', 'if-range']) {
    const value = request.headers.get(key);
    if (value) headers[key] = value;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const upstream = await fetch(target, { method, headers, redirect: 'follow', signal: controller.signal });
    const responseHeaders = new Headers();
    upstream.headers.forEach((v, k) => { if (!['set-cookie', 'content-security-policy', 'content-length', 'transfer-encoding', 'connection'].includes(k.toLowerCase())) responseHeaders.set(k, v); });
    responseHeaders.set('Access-Control-Allow-Origin', '*');
    responseHeaders.set('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
    responseHeaders.set('Access-Control-Allow-Headers', 'Range,Origin,Accept,Content-Type,If-Range');
    responseHeaders.set('Access-Control-Expose-Headers', 'Content-Length,Content-Range,Accept-Ranges');
    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: responseHeaders });
    const finalUrl = upstream.url || target;
    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const isPlaylist = /\.m3u8(?:[?#]|$)/i.test(new URL(finalUrl).pathname + new URL(finalUrl).search) || contentType.includes('mpegurl');
    if (isPlaylist && upstream.ok) {
      let text = await upstream.text();
      const proxy = (raw) => {
        const absolute = new URL(raw.trim(), finalUrl).href;
        return makeStreamUrl(absolute, ref || finalUrl, headers);
      };
      text = text.replace(/URI=(['"])([^'"]+)\1/g, (_m, q, value) => 'URI=' + q + proxy(value) + q)
        .split(/\r?\n/).map((line) => line.trim() && !line.trim().startsWith('#') ? proxy(line) : line).join('\n');
      responseHeaders.set('Content-Type', 'application/vnd.apple.mpegurl');
      return new Response(text, { status: upstream.status, headers: responseHeaders });
    }
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
  } catch (err) {
    return new Response('No se pudo recuperar el stream: ' + err.message, { status: 502, headers: { 'Access-Control-Allow-Origin': '*' } });
  } finally { clearTimeout(timeout); }
}

function registerIpc() {
  ipcMain.handle('native:request', async (event, args) => { checkTrustedSender(event); return doHttpRequest(args); });
  ipcMain.handle('native:sha256', (event, value) => { checkTrustedSender(event); return createHash('sha256').update(String(value)).digest('hex'); });
  ipcMain.handle('native:clear-cache', (event) => { checkTrustedSender(event); return true; });
  ipcMain.on('app:exit', (event) => { checkTrustedSender(event); app.quit(); });
  ipcMain.handle('anime:call', async (event, args) => {
    checkTrustedSender(event);
    const req = args || {};
    const parsed = parseHeaderJson(req.args);
    return animeCommand(req.action, req.provider, parsed);
  });
  ipcMain.handle('anime:resolve', async (event, args) => {
    checkTrustedSender(event);
    try { return await animeCommand('resolve', '', { url: args && args.url, referer: args && args.referer || '' }); }
    catch (_) { return { url: args && args.url || '', headers: {}, hls: false, needsWebView: true }; }
  });
  ipcMain.handle('browser:open', (event, args) => {
    checkTrustedSender(event); const a = args || {}; openProviderWindow(a.url, a.title); return true;
  });
  ipcMain.handle('player:open', (event, args) => {
    checkTrustedSender(event);
    const child = new BrowserWindow({ width: 1160, height: 760, minWidth: 780, minHeight: 500, title: (args && args.title) || 'KawaiiManga · Reproductor', backgroundColor: '#07070b', autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true } });
    child.loadURL('kawaii://app/player.html?' + new URLSearchParams({ data: JSON.stringify(args || {}) }).toString());
    return true;
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({ width: 1440, height: 920, minWidth: 900, minHeight: 650, show: false, title: 'KawaiiManga', backgroundColor: '#0a0912', autoHideMenuBar: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: true } });
  mainWindow.once('ready-to-show', () => { mainWindow.show(); mainWindow.focus(); });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isPublicHttpUrl(url)) openProviderWindow(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('kawaii://app/')) event.preventDefault();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadURL('kawaii://app/index.html');
}

function installMenu() {
  const template = [
    { label: 'Archivo', submenu: [{ label: 'Inicio', accelerator: 'Alt+Home', click: () => mainWindow && mainWindow.webContents.executeJavaScript("location.hash='#/home'") }, { type: 'separator' }, { role: 'quit', label: 'Salir' }] },
    { label: 'Navegación', submenu: [
      { label: 'Inicio', accelerator: 'Ctrl+1', click: () => mainWindow && mainWindow.webContents.executeJavaScript("location.hash='#/home'") },
      { label: 'Catálogo', accelerator: 'Ctrl+2', click: () => mainWindow && mainWindow.webContents.executeJavaScript("location.hash='#/catalog'") },
      { label: 'Géneros', accelerator: 'Ctrl+3', click: () => mainWindow && mainWindow.webContents.executeJavaScript("location.hash='#/genres'") },
      { label: 'Anime', accelerator: 'Ctrl+4', click: () => mainWindow && mainWindow.webContents.executeJavaScript("location.hash='#/anime'") },
      { label: 'Biblioteca', accelerator: 'Ctrl+5', click: () => mainWindow && mainWindow.webContents.executeJavaScript("location.hash='#/library'") },
      { label: 'Ajustes', accelerator: 'Ctrl+6', click: () => mainWindow && mainWindow.webContents.executeJavaScript("location.hash='#/settings'") },
      { label: 'Buscar', accelerator: 'Ctrl+K', click: () => mainWindow && mainWindow.webContents.executeJavaScript("document.getElementById('btnSearch')?.click()") },
      { role: 'reload', label: 'Recargar' }
    ] },
    { label: 'Ayuda', submenu: [{ label: 'Atajos de teclado', click: () => mainWindow && mainWindow.webContents.executeJavaScript("alert('Ctrl+K: buscar · Ctrl+1–6: secciones · Esc: atrás/cerrar · Flechas/Pág. arriba/abajo: lector')") }] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(async () => {
  protocol.handle('kawaii', async (request) => {
    try {
      const file = appFilePath(request.url);
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response('Not found', { status: 404 });
      const bytes = await fs.promises.readFile(file);
      return new Response(bytes, { headers: { 'Content-Type': mimeType(file), 'Cache-Control': /\.(?:html|js|css)$/.test(file) ? 'no-cache' : 'public, max-age=86400' } });
    } catch (err) { return new Response('Not found', { status: 404 }); }
  });
  protocol.handle('kmstream', async (request) => {
    if (request.method === 'OPTIONS') return streamRequest(request);
    return streamRequest(request);
  });
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const u = new URL(details.url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const special = Array.from(SPECIAL_REFERERS.entries()).find(([domain]) => host === domain || host.endsWith('.' + domain));
    const headers = details.requestHeaders;
    if (special) headers.Referer = special[1];
    if (!headers['User-Agent']) headers['User-Agent'] = USER_AGENT;
    callback({ requestHeaders: headers });
  });
  registerIpc(); installMenu(); createMainWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createMainWindow(); });
});

app.on('before-quit', () => {
  if (animeProcess && animeProcess.exitCode === null) {
    try { animeProcess.stdin.write('{"id":"shutdown","action":"shutdown"}\n'); } catch (_) {}
    setTimeout(() => { if (animeProcess && animeProcess.exitCode === null) animeProcess.kill(); }, 1600).unref();
  }
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
