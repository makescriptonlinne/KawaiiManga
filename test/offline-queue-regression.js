'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../app/assets/js/app.js'), 'utf8');
const begin = source.indexOf('  const offlineIsAdult =');
const end = source.indexOf('  async function viewDownloads()', begin);
assert(begin >= 0 && end > begin, 'No se encontró la implementación de la cola');
const block = source.slice(begin, end);

function harness({ adult = false, pages, saved = [] } = {}) {
  const calls = { pages: [], saves: [], cancels: [], active: 0, maxActive: 0 };
  const S = { settings: { adult, saver: false }, downloadQueue: [], downloadQueueBusy: false, downloadQueueSequence: 0 };
  const regular = { id: 'mangadex', adult: false, pages: async (...args) => { calls.pages.push(args); return pages ? pages(...args) : ['https://mangadex.network/page-1.jpg']; } };
  const sensitive = { id: 'hitomi', adult: true, pages: async (...args) => { calls.pages.push(args); return pages ? pages(...args) : ['https://gold-usergeneratedcontent.net/page-1.jpg']; } };
  const API = { byId: (id) => id === 'mangadex' ? regular : id === 'hitomi' ? sensitive : null };
  const window = { NativeHTTP: { offlineCancel: (id) => calls.cancels.push(id) } };
  const offlineCall = async (method, ...args) => {
    if (method === 'offlineList') return { items: saved };
    if (method === 'offlineSave') {
      calls.saves.push(args);
      calls.active++;
      calls.maxActive = Math.max(calls.maxActive, calls.active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      calls.active--;
      return { ok: true };
    }
    throw new Error('método no esperado: ' + method);
  };
  const api = new Function('API', '$', 'esc', 'srcName', 'S', 'offlineCall', 'toast', 'OFFLINE_SUPPORTED', 'window',
    block + '\nreturn { queueOfflineChapter, pumpOfflineQueue, cancelOfflineQueueJob };')(
    API, () => null, String, (id) => id, S, offlineCall, () => {}, new Set(['mangadex', 'hitomi']), window);
  const chapter = (id) => ({ id, label: 'Cap. ' + id, num: Number(id) || 0 });
  const waitFor = async (fn, message) => {
    for (let i = 0; i < 250; i++) { if (fn()) return; await new Promise((resolve) => setTimeout(resolve, 4)); }
    assert.fail(message);
  };
  return { ...api, S, calls, chapter, waitFor };
}

(async () => {
  {
    const h = harness();
    await h.queueOfflineChapter('mangadex', 'm-1', h.chapter('1'), 'Manga', '');
    await h.queueOfflineChapter('mangadex', 'm-1', h.chapter('1'), 'Manga', '');
    await h.queueOfflineChapter('mangadex', 'm-1', h.chapter('2'), 'Manga', '');
    await h.waitFor(() => !h.S.downloadQueueBusy && h.S.downloadQueue.filter((j) => j.status === 'done').length === 2, 'La cola no terminó ambos capítulos');
    assert.equal(h.S.downloadQueue.length, 2, 'Debe deduplicar trabajos en memoria');
    assert.equal(h.calls.saves.length, 2, 'Debe hacer un guardado por capítulo');
    assert.equal(h.calls.maxActive, 1, 'Las descargas no se serializaron');
    assert.equal(h.calls.saves[0].length, 7, 'offlineSave debe recibir la firma Android exacta');
    assert.equal(h.calls.saves[0][0], 'mangadex');
    assert.ok(h.calls.saves[0][6].includes('https://'), 'URLs solo se envían directamente al puente de guardado');
  }
  {
    const h = harness({ saved: [{ source: 'mangadex', mangaId: 'm-1', chapterId: '1' }] });
    await h.queueOfflineChapter('mangadex', 'm-1', h.chapter('1'), 'Manga', '');
    assert.equal(h.S.downloadQueue.length, 0, 'No debe encolar capítulos ya almacenados');
    assert.equal(h.calls.pages.length, 0);
  }
  {
    let release;
    const h = harness({ pages: async () => new Promise((resolve) => { release = resolve; }) });
    await h.queueOfflineChapter('mangadex', 'm-1', h.chapter('1'), 'Manga', '');
    await h.waitFor(() => h.S.downloadQueue[0]?.status === 'loading', 'No empezó la primera lectura de páginas');
    await h.queueOfflineChapter('mangadex', 'm-1', h.chapter('2'), 'Manga', '');
    const second = h.S.downloadQueue.find((j) => j.chapter.id === '2');
    h.cancelOfflineQueueJob(second);
    release(['https://mangadex.network/one.jpg']);
    await h.waitFor(() => !h.S.downloadQueueBusy && h.S.downloadQueue.find((j) => j.chapter.id === '1')?.status === 'done', 'No terminó trabajo tras cancelación');
    assert.equal(h.calls.pages.length, 1, 'No debe iniciar un capítulo cancelado en cola');
    assert.equal(second.status, 'cancelled');
  }
  {
    let attempts = 0;
    const h = harness({ pages: async () => { attempts++; if (attempts === 1) throw new Error('fallo temporal'); return ['https://mangadex.network/retry.jpg']; } });
    await h.queueOfflineChapter('mangadex', 'm-1', h.chapter('3'), 'Reintento', '');
    await h.waitFor(() => !h.S.downloadQueueBusy && h.S.downloadQueue[0]?.status === 'error', 'No mostró el estado de error para reintento');
    h.S.downloadQueue[0].status = 'queued';
    h.S.downloadQueue[0].cancelRequested = false;
    h.pumpOfflineQueue();
    await h.waitFor(() => !h.S.downloadQueueBusy && h.S.downloadQueue[0]?.status === 'done', 'El reintento no terminó correctamente');
    assert.equal(attempts, 2, 'Debe volver a resolver páginas en el reintento');
    assert.equal(h.calls.saves.length, 1, 'El intento fallido no debe guardar parcialmente');
  }
  {
    const h = harness({ adult: false });
    await h.queueOfflineChapter('hitomi', 'gallery-1', h.chapter('chapter-1'), 'No debe mostrarse', '');
    assert.equal(h.S.downloadQueue.length, 0, 'No debe encolar fuente adulta con el acceso desactivado');
    assert.equal(h.calls.pages.length, 0, 'No debe consultar páginas adultas sin opt-in');
    assert.equal(h.calls.saves.length, 0);
  }
  {
    let release;
    const h = harness({ adult: true, pages: async () => new Promise((resolve) => { release = resolve; }) });
    await h.queueOfflineChapter('hitomi', 'gallery-1', h.chapter('chapter-1'), 'Temporal', '');
    await h.waitFor(() => h.S.downloadQueue[0]?.status === 'loading', 'No empezó la resolución adulta habilitada');
    h.S.settings.adult = false;
    release(['https://gold-usergeneratedcontent.net/page.jpg']);
    await h.waitFor(() => !h.S.downloadQueueBusy, 'La cola no terminó después de revocar +18');
    assert.equal(h.calls.saves.length, 0, 'No debe guardar después de revocar el acceso +18');
    assert.equal(h.S.downloadQueue.length, 0, 'Debe purgar de la cola trabajos +18 revocados');
  }
  console.log('offline-queue-regression: OK (deduplicación, serialización, cancelación, reintento y gate +18)');
})().catch((error) => { console.error(error); process.exitCode = 1; });
