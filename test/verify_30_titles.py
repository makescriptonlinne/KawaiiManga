import asyncio
import json
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import urlparse

import requests
from playwright.async_api import async_playwright

ROOT = Path('/home/ubuntu/manga_app')
BASE = 'http://127.0.0.1:8898/index.html#/home'
INIT = (ROOT / 'test/init.js').read_text(encoding='utf-8')
OUT = ROOT / 'test/provider-30-runtime-results.json'
REF = {
    'img1mw.xyz': 'https://manhwaweb.com/',
    'img2mw.xyz': 'https://manhwaweb.com/',
    'uploads.manhwaweb.com': 'https://manhwaweb.com/',
    'imagizer.imageshack.com': 'https://manhwaweb.com/',
    'cdn.readdetectiveconan.com': 'https://mangapill.com/',
    'uploads.mangadex.org': 'https://mangadex.org/',
    'mangadex.network': 'https://mangadex.org/',
    'gold-usergeneratedcontent.net': 'https://hitomi.la/',
    'hitomi.la': 'https://hitomi.la/',
}
UA = {
    'mangadex': 'KawaiiManga/1.0 (Android; +https://kawaiimanga.app)',
}


def request_image(url, source):
    if not url:
        return {'status': 'no-url'}
    host = urlparse(url).hostname or ''
    ref = next((v for domain, v in REF.items() if host == domain or host.endswith('.' + domain)), None)
    headers = {'User-Agent': UA.get(source, 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36')}
    if ref:
        headers['Referer'] = ref
    started = time.monotonic()
    try:
        with requests.get(url, headers=headers, timeout=18, stream=True, allow_redirects=True) as response:
            response.raw.read(1)
            return {
                'status': response.status_code,
                'content_type': response.headers.get('content-type', ''),
                'host': host,
                'elapsed_ms': round((time.monotonic() - started) * 1000),
            }
    except Exception as exc:
        return {'status': 'error', 'host': host, 'error': str(exc), 'elapsed_ms': round((time.monotonic() - started) * 1000)}


async def main():
    page_errors = []
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
        page = await browser.new_page(ignore_https_errors=True)
        page.on('pageerror', lambda exc: page_errors.append(str(exc)))
        await page.add_init_script(INIT)
        await page.goto(BASE, wait_until='load')
        payload_promise = page.evaluate('''async () => {
          const sources = API.SOURCES.filter(p => !p.metaOnly && typeof p.pages === 'function');
          const out = [];
          for (const p of sources) {
            const row = {id:p.id, name:p.name, requested:30, titles:[]};
            try {
              const first = await p.browse({type:'todos', genre:'', order:'popular', page:0});
              const second = await p.browse({type:'todos', genre:'', order:'popular', page:1});
              const unique = new Map();
              [...(first.items||[]), ...(second.items||[])].forEach(m => {
                const key = String(m.src) + ':' + String(m.id);
                if (m.id && !unique.has(key)) unique.set(key, m);
              });
              const candidates = Array.from(unique.values()).slice(0, 30);
              row.catalogCandidates = candidates.length;
              for (let i=0; i<candidates.length; i++) {
                const m = candidates[i];
                const item = {id:m.id, title:m.title, catalogCover:m.cover||''};
                try {
                  const d = await p.detail(m.id);
                  item.detailTitle = d.manga && d.manga.title || '';
                  item.detailCover = d.manga && d.manga.cover || item.catalogCover;
                  const chapters = d.chapters || [];
                  item.chapterCount = chapters.length;
                  if (chapters.length) {
                    const chapter = chapters[0];
                    item.firstChapter = {id:chapter.id, label:chapter.label, lang:chapter.lang||''};
                    try {
                      const urls = await p.pages(chapter.id, m.id, {}, chapter);
                      item.pageCount = (urls||[]).length;
                      item.samplePage = (urls||[])[0] || '';
                    } catch (e) { item.pageError = String(e); }
                  }
                } catch (e) { item.detailError = String(e); }
                row.titles.push(item);
                await new Promise(resolve => setTimeout(resolve, 120));
              }
            } catch (e) { row.catalogError = String(e); }
            out.push(row);
          }
          return out;
        }''')
        payload = await asyncio.wait_for(payload_promise, timeout=900)
        await browser.close()

    urls = []
    for source in payload:
        for item in source.get('titles', []):
            item['coverCheckIndex'] = len(urls)
            urls.append((source['id'], 'cover', item.get('detailCover') or item.get('catalogCover') or ''))
            if item.get('samplePage'):
                item['pageCheckIndex'] = len(urls)
                urls.append((source['id'], 'page', item['samplePage']))

    checks = [None] * len(urls)
    with ThreadPoolExecutor(max_workers=3) as pool:
        pending = {pool.submit(request_image, url, source): idx for idx, (source, _, url) in enumerate(urls)}
        for future in as_completed(pending):
            idx = pending[future]
            try:
                checks[idx] = future.result()
            except Exception as exc:
                checks[idx] = {'status': 'error', 'error': str(exc)}

    for source in payload:
        for item in source.get('titles', []):
            item['coverCheck'] = checks[item.pop('coverCheckIndex')]
            if 'pageCheckIndex' in item:
                item['pageCheck'] = checks[item.pop('pageCheckIndex')]
        titles = source.get('titles', [])
        source['summary'] = {
            'tested': len(titles),
            'detail_ok': sum(bool(x.get('detailTitle')) and not x.get('detailError') for x in titles),
            'with_chapters': sum(int(x.get('chapterCount') or 0) > 0 for x in titles),
            'with_pages': sum(int(x.get('pageCount') or 0) > 0 for x in titles),
            'cover_http_200': sum(isinstance(x.get('coverCheck', {}).get('status'), int) and 200 <= x['coverCheck']['status'] < 300 for x in titles),
            'sample_page_http_200': sum(isinstance(x.get('pageCheck', {}).get('status'), int) and 200 <= x['pageCheck']['status'] < 300 for x in titles),
        }

    result = {'providers': payload, 'pageErrors': page_errors, 'note': 'Reader sources only; requests used public provider routes with ordinary User-Agent and documented/site referrers; no anti-bot or access-control bypass.'}
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'providers': [{'id': p['id'], 'name': p['name'], 'summary': p.get('summary'), 'catalogCandidates': p.get('catalogCandidates'), 'catalogError': p.get('catalogError')} for p in payload], 'pageErrors': page_errors, 'saved': str(OUT)}, ensure_ascii=False, indent=2))


asyncio.run(main())
