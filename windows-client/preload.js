'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function netRequest(id, method, url, headers, body, responseType) {
  return ipcRenderer.invoke('native:request', {
    id: String(id || ''), method: String(method || 'GET'), url: String(url || ''),
    headers: typeof headers === 'string' ? headers : JSON.stringify(headers || {}),
    body: body || '', responseType: responseType || 'text'
  });
}

contextBridge.exposeInMainWorld('NativeHTTP', Object.freeze({
  request(id, method, url, headers, body) { return netRequest(id, method, url, headers, body, 'text'); },
  requestBinary(id, method, url, headers, body) { return netRequest(id, method, url, headers, body, 'arraybuffer'); },
  sha256Hex(value) { return ipcRenderer.invoke('native:sha256', String(value)); },
  clearImageCache() { return ipcRenderer.invoke('native:clear-cache'); },
  exit() { ipcRenderer.send('app:exit'); }
}));

contextBridge.exposeInMainWorld('AnimeHTTP', Object.freeze({
  call(id, provider, action, args) {
    return ipcRenderer.invoke('anime:call', { id, provider, action, args: args || '{}' });
  },
  openBrowserPage(url, title, provider) {
    return ipcRenderer.invoke('browser:open', { url, title, provider });
  },
  openPlayer(url, title, referer, provider, animeId, episode, previousUrl, previousTitle, nextUrl, nextTitle, alternates) {
    return ipcRenderer.invoke('player:open', { url, title, referer, provider, animeId, episode, previousUrl, previousTitle, nextUrl, nextTitle, alternates });
  }
}));

contextBridge.exposeInMainWorld('KawaiiDesktop', Object.freeze({
  resolveStream(url, referer) { return ipcRenderer.invoke('anime:resolve', { url, referer }); },
  streamUrl(url, referer, headers) {
    const qs = new URLSearchParams({ url: String(url || ''), referer: String(referer || ''), headers: JSON.stringify(headers || {}) });
    return 'kmstream://app/proxy?' + qs.toString();
  },
  openPage(url, title) { return ipcRenderer.invoke('browser:open', { url, title }); },
  closeWindow() { window.close(); }
}));
